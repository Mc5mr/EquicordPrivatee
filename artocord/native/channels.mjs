/* SPDX-License-Identifier: GPL-3.0-or-later */
import path from 'node:path';
export const CHANNELS=Object.freeze({
 stable:Object.freeze({id:'stable',name:'artocord',appId:'com.mc5mr.artocord',executable:'artocord.exe',profile:'artocord-desktop',discordFolder:'Discord',discordExecutable:'Discord.exe',discordHost:'discord.com',artifactPrefix:'artocord-Setup-',sibling:'canary'}),
 canary:Object.freeze({id:'canary',name:'artocord Canary',appId:'com.mc5mr.artocord.canary',executable:'artocord-canary.exe',profile:'artocord-canary-desktop',discordFolder:'DiscordCanary',discordExecutable:'DiscordCanary.exe',discordHost:'canary.discord.com',artifactPrefix:'artocord-Canary-Setup-',sibling:'stable'})
});
export function channelInfo(id){if(!Object.hasOwn(CHANNELS,id))throw Error('Unknown artocord channel');return CHANNELS[id];}
export function channelPaths({appData,localAppData,channel}){
 const selected=channelInfo(channel),profile=path.resolve(appData,selected.profile);
 return {profile,license:path.resolve(appData,'artocord-license'),registry:path.resolve(appData,'artocord-launchers'),runtime:path.resolve(localAppData,'artocord-native',selected.id,selected.discordFolder)};
}
export function installerName(channel,version){if(!/^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(version))throw Error('Invalid application version');return channelInfo(channel).artifactPrefix+version+'.exe';}
