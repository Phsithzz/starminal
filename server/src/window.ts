import { execFile } from 'node:child_process'
import { join } from 'node:path'
import type { Found } from '@starminal/shared'

/** In the order of the exit codes below. */
const RESULTS: Found[] = ['front', 'blinks', 'tabs', 'lost']

/**
 * A program in a terminal knows its console, and the console knows its window. Every other program is inside the first
 * window among the programs that started it. The result is the exit code, because the output goes away with the console.
 */
const SCRIPT = String.raw`
$ErrorActionPreference = 'Stop'
trap { exit 3 }
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices; using System.Text;
public static class Win {
  [DllImport("kernel32.dll")] static extern bool AttachConsole(uint id);
  [DllImport("kernel32.dll")] static extern bool FreeConsole();
  [DllImport("kernel32.dll")] static extern IntPtr GetConsoleWindow();
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern uint GetConsoleTitle(StringBuilder text, uint size);
  [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr window, uint which);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr window);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr window, int how);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr window);
  [DllImport("user32.dll")] static extern bool FlashWindow(IntPtr window, bool invert);
  [DllImport("user32.dll")] static extern void mouse_event(uint what, uint x, uint y, uint data, UIntPtr extra);
  public static string Title = "";
  public static IntPtr OfConsole(uint id) {
    FreeConsole();
    if (!AttachConsole(id)) return IntPtr.Zero;
    var text = new StringBuilder(1024);
    GetConsoleTitle(text, 1024);
    Title = text.ToString();
    var window = GetAncestor(GetConsoleWindow(), 3);
    FreeConsole();
    return IsWindowVisible(window) ? window : IntPtr.Zero;
  }
  public static bool Front(IntPtr window) {
    if (IsIconic(window)) ShowWindow(window, 9);
    for (var i = 0; i < 4; i++) {
      // Windows listens only to the program that had the last input. This is a mouse that does not move.
      if (i > 0) mouse_event(1, 0, 0, 0, UIntPtr.Zero);
      SetForegroundWindow(window);
      System.Threading.Thread.Sleep(60);
      if (GetForegroundWindow() == window) return true;
    }
    FlashWindow(window, true);
    return false;
  }
}
'@
$id = [uint32]$env:STARMINAL_FIND
$window = [Win]::OfConsole($id)
$inTerminal = $window -ne [IntPtr]::Zero
for ($i = 0; -not $inTerminal -and $id -and $i -lt 12; $i++) {
  $program = Get-Process -Id $id -ErrorAction SilentlyContinue
  # Windows itself started the rest, and its window is only the desktop or a folder.
  if (-not $program -or $program.ProcessName -eq 'explorer') { exit 3 }
  $window = $program.MainWindowHandle
  if ($window -and $window -ne [IntPtr]::Zero) { break }
  $id = (Get-CimInstance Win32_Process -Filter "ProcessId=$id").ParentProcessId
}
if (-not $window -or $window -eq [IntPtr]::Zero) { exit 3 }
# Of another program only the app is known, not which of its windows or tabs has the session.
$sure = $inTerminal
if ($inTerminal) {
  Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
  $a = [System.Windows.Automation.AutomationElement]
  $isTab = New-Object System.Windows.Automation.PropertyCondition($a::ControlTypeProperty, [System.Windows.Automation.ControlType]::TabItem)
  $tabs = @($a::FromHandle($window).FindAll('Descendants', $isTab))
  if ($tabs.Count -gt 1) {
    # Claude Code turns a small sign in front of the name while it works.
    $sign = '^[^\p{L}\p{N}]+'
    $name = [Win]::Title -replace $sign
    $same = @($tabs | Where-Object { ($_.Current.Name -replace $sign) -eq $name })
    $sure = $same.Count -eq 1
    if ($sure) { $same[0].GetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern).Select() }
  }
}
if (-not [Win]::Front($window)) { exit 1 }
if (-not $sure) { exit 2 }
exit 0
`

/** Brings the window of a running program to the front. It presses no key and types nothing. */
export function bringToFront(pid: number): Promise<Found> {
  return new Promise(done => {
    const shell = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32/WindowsPowerShell/v1.0/powershell.exe')
    execFile(shell, ['-NoProfile', '-NonInteractive', '-Command', SCRIPT], { windowsHide: true, timeout: 15_000, env: { ...process.env, STARMINAL_FIND: String(pid) } },
      error => done(error ? RESULTS[Number(error.code)] ?? 'lost' : 'front'))
  })
}
