param([Parameter(Mandatory=$true)][string]$RuntimeRoot)
$ErrorActionPreference='Stop'
Add-Type -TypeDefinition @'
using System;using System.Runtime.InteropServices;
public static class ArtocordWindowProperties {
 [StructLayout(LayoutKind.Sequential)]public struct Key{public Guid format;public uint id;}
 [StructLayout(LayoutKind.Explicit,Size=24)]public struct Value{[FieldOffset(0)]public ushort type;[FieldOffset(8)]public IntPtr text;}
 [ComImport,Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]public interface Store{
  [PreserveSig]int GetCount(out uint count);[PreserveSig]int GetAt(uint index,out Key key);[PreserveSig]int GetValue(ref Key key,out Value value);[PreserveSig]int SetValue(ref Key key,ref Value value);[PreserveSig]int Commit();
 }
 [DllImport("shell32.dll",PreserveSig=true)]static extern int SHGetPropertyStoreForWindow(IntPtr window,ref Guid iid,[MarshalAs(UnmanagedType.Interface)]out Store store);
 [DllImport("ole32.dll")]static extern int PropVariantClear(ref Value value);
 public static string Read(IntPtr window,uint id){Guid iid=new Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99");Store store;Marshal.ThrowExceptionForHR(SHGetPropertyStoreForWindow(window,ref iid,out store));var key=new Key{format=new Guid("9F4C2855-9F79-4B39-A8D0-E1D42DE1D5F3"),id=id};Value value;Marshal.ThrowExceptionForHR(store.GetValue(ref key,out value));try{return value.type==31?Marshal.PtrToStringUni(value.text):null;}finally{PropVariantClear(ref value);Marshal.ReleaseComObject(store);}}
}
'@
$process=Get-Process -Name Discord | Where-Object { $_.Path -and $_.Path.StartsWith($RuntimeRoot,[StringComparison]::OrdinalIgnoreCase) -and $_.MainWindowHandle -ne 0 } | Select-Object -First 1
if(!$process){throw 'Native app window not found'}
@{appId=[ArtocordWindowProperties]::Read($process.MainWindowHandle,5);icon=[ArtocordWindowProperties]::Read($process.MainWindowHandle,3);relaunch=[ArtocordWindowProperties]::Read($process.MainWindowHandle,2);title=$process.MainWindowTitle}|ConvertTo-Json -Compress
