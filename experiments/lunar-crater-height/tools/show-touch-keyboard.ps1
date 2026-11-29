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

    public static void Show() {
        var pane = (IFrameworkInputPane)Activator.CreateInstance(Type.GetTypeFromCLSID(
            new Guid("D5120AA3-46BA-44C5-822D-CA8092C1FC72")));
        try {
            Rect rect;
            pane.Location(out rect);
            if (rect.Bottom > rect.Top) return;
            var keyboard = (ITipInvocation)Activator.CreateInstance(Type.GetTypeFromCLSID(
                new Guid("4CE576FA-83DC-4F88-951C-9D0782B4E376")));
            try { keyboard.Toggle(GetForegroundWindow()); }
            finally { Marshal.ReleaseComObject(keyboard); }
            for (int i=0; i<20; i++) {
                Thread.Sleep(75);
                pane.Location(out rect);
                if (rect.Bottom > rect.Top) return;
            }
            throw new InvalidOperationException("Windows did not display the touch keyboard.");
        } finally { Marshal.ReleaseComObject(pane); }
    }
}
"@
if (-not (Get-Process TabTip -ErrorAction SilentlyContinue)) {
    Start-Process -FilePath (Join-Path $env:CommonProgramFiles 'Microsoft Shared\ink\TabTip.exe') -WindowStyle Hidden
    Start-Sleep -Milliseconds 350
}
[LunarTouchKeyboard]::Show()
