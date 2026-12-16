/* SPDX-License-Identifier: GPL-3.0-or-later */
import path from 'node:path';
export const CHANNELS=Object.freeze({
 stable:Object.freeze({id:'stable',name:'kyvecord',appId:'com.mc5mr.kyvecord.main',executable:'artocord.exe',profile:'artocord-desktop',hostChannel:'stable',discordFolder:'Discord',discordExecutable:'Discord.exe',discordHost:'discord.com',artifactPrefix:'artocord-Setup-',sibling:'second'}),
 second:Object.freeze({id:'second',name:'kyvecord',appId:'com.mc5mr.kyvecord.second',executable:'artocord-second.exe',profile:'artocord-second-desktop',hostChannel:'stable',discordFolder:'Discord',discordExecutable:'Discord.exe',discordHost:'discord.com',artifactPrefix:'artocord-Second-Setup-',sibling:'stable'})
});
export function channelInfo(id){if(!Object.hasOwn(CHANNELS,id))throw Error('Unknown artocord channel');return CHANNELS[id];}
export function channelPaths({appData,localAppData,channel}){
 const selected=channelInfo(channel),profile=path.resolve(appData,selected.profile);
 return {profile,license:path.resolve(appData,'artocord-license'),registry:path.resolve(appData,'artocord-launchers'),runtime:path.resolve(localAppData,'artocord-native',selected.id,selected.discordFolder)};
}
export function installerName(channel,version){if(!/^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(version))throw Error('Invalid application version');return channelInfo(channel).artifactPrefix+version+'.exe';}
