/* SPDX-License-Identifier: GPL-3.0-or-later */
import {channelInfo} from './channels.mjs';
// Old versions pass /D pointing to the possibly damaged legacy install.
// Use independent shell IDs and folders. Neither contains any user data.
export function installerOptions(channel,version) {
    channelInfo(channel);
    if(!/^\d+\.\d+\.\d+$/.test(version)) throw Error('Invalid version');
    const slot=channel==='stable'?'Main':'Second';
    const key='Software\\artocord\\Channels\\'+channel;
    const script=[
        '!macro customInit',
        '  StrCpy $INSTDIR "$LOCALAPPDATA\\Programs\\KyvecordDesktop\\'+slot+'"',
        '!macroend',
        '!macro customInstall',
        '  WriteRegStr HKCU "'+key+'" "InstallDir" "$INSTDIR"',
        '  WriteRegStr HKCU "'+key+'" "Version" "'+version+'"',
        '!macroend',
        '!macro customUnInstall',
        '  ReadRegStr $0 HKCU "'+key+'" "InstallDir"',
        '  ${If} $0 == "$INSTDIR"',
        '  ${AndIfNot} ${isUpdated}',
        '    DeleteRegKey HKCU "'+key+'"',
        '  ${EndIf}',
        '!macroend',''
    ].join('\n');
    return {script,shortcutName:channel==='stable'?'kyvecord':'kyvecord (2)',slot};
}
