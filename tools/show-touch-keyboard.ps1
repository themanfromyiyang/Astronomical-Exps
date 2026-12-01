param([switch]$Hide, [switch]$Bounds)
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
using System.Threading;

public static class LunarTouchKeyboard {
    [StructLayout(LayoutKind.Sequential)]
    struct Rect { public int Left, Top, Right, Bottom; }

    [ComImport, Guid("5752238B-24F0-495A-82F1-2FD593056796"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IFrameworkInputPane {
        void Advise(IntPtr window, IntPtr handler, out uint cookie);
        void AdviseWithHWND(IntPtr window, IntPtr handler, out uint cookie);
        void Unadvise(uint cookie);
        void Location(out Rect rect);
    }

    [ComImport, Guid("37C994E7-432B-4834-A2F7-DCE1F13B834B"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface ITipInvocation { void Toggle(IntPtr window); }

    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();

    public static int[] Bounds() {
        var pane = (IFrameworkInputPane)Activator.CreateInstance(Type.GetTypeFromCLSID(
            new Guid("D5120AA3-46BA-44C5-822D-CA8092C1FC72")));
        try {
            Rect rect;
            pane.Location(out rect);
            return new int[] {rect.Left, rect.Top, rect.Right, rect.Bottom};
        } finally { Marshal.ReleaseComObject(pane); }
    }
    public static void SetVisible(bool visible) {
        var pane = (IFrameworkInputPane)Activator.CreateInstance(Type.GetTypeFromCLSID(
            new Guid("D5120AA3-46BA-44C5-822D-CA8092C1FC72")));
        try {
            Rect rect;
            pane.Location(out rect);
            if ((rect.Bottom > rect.Top) == visible) return;
            var keyboard = (ITipInvocation)Activator.CreateInstance(Type.GetTypeFromCLSID(
                new Guid("4CE576FA-83DC-4F88-951C-9D0782B4E376")));
            try {
                var window = GetForegroundWindow();
                for (int attempt=0; attempt<2; attempt++) {
                    pane.Location(out rect);
                    if ((rect.Bottom > rect.Top) == visible) return;
                    keyboard.Toggle(window);
                    for (int i=0; i<25; i++) {
                        Thread.Sleep(80);
                        pane.Location(out rect);
                        if ((rect.Bottom > rect.Top) == visible) return;
                    }
                }
            } finally { Marshal.ReleaseComObject(keyboard); }
            throw new InvalidOperationException("Windows did not reach the requested touch keyboard state.");
        } finally { Marshal.ReleaseComObject(pane); }
    }
}
"@
if ($Bounds) {
    return [LunarTouchKeyboard]::Bounds()
}
if (-not $Hide -and -not (Get-Process TabTip -ErrorAction SilentlyContinue)) {
    Start-Process -FilePath (Join-Path $env:CommonProgramFiles 'Microsoft Shared\ink\TabTip.exe') -WindowStyle Hidden
    Start-Sleep -Milliseconds 350
}
[LunarTouchKeyboard]::SetVisible(-not $Hide)
