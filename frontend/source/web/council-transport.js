import recordings from './council-recordings.json';
import {createRecordedTransport} from './council-replay.js';
import {createNow,createSim} from './council-now.js';
import {createArchiveTransport} from './council-archive.js';
import {createLifecycleTransport,FIXTURE_EVENTS} from './council-lifecycle.js';
const local=['localhost','127.0.0.1','[::1]'].includes(location.hostname);
const params=new URLSearchParams(location.search);
// If requested, archive replay takes precedence over every other mode; never live-connect.
export const archiveMode=params.has('archive');
export const archiveId=params.get('archive');
// This route is always offline and takes precedence over quotation mode.
export const lifecycleMode=!archiveMode&&params.has('lifecycle');
export const lifecycleScenario=Object.prototype.hasOwnProperty.call(FIXTURE_EVENTS,params.get('lifecycle'))?params.get('lifecycle'):'roundtrip';
const NOW=params.get('now');
export const nowMode=!archiveMode&&!lifecycleMode&&(NOW==='1'||NOW==='sim');
export const now=NOW==='sim'&&nowMode?createSim():nowMode?createNow(window.__feed?{feedOnly:window.__feed}:{}):null;
export const recordedMode=archiveMode||lifecycleMode||(!nowMode&&(!local||params.get('replay')==='1'));
const replay=archiveMode?createArchiveTransport(archiveId):lifecycleMode?createLifecycleTransport(lifecycleScenario):createRecordedTransport(recordings);
export const councilFetch=(path,options)=>nowMode?now.fetch(path,options):recordedMode?replay(path,options):fetch(path,options);
