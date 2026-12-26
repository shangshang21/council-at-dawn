import recordings from './council-recordings.json';
import {createRecordedTransport} from './council-replay.js';
import {createNow,createSim} from './council-now.js';
const local=['localhost','127.0.0.1','[::1]'].includes(location.hostname);
// Only explicitly local loopback can contact the loopback backend.
// Public hosts ALWAYS show the embedded fixed records, never invoke an API.
const NOW=new URLSearchParams(location.search).get('now');
export const nowMode=NOW==='1'||NOW==='sim';
export const now=NOW==='sim'?createSim():nowMode?createNow(window.__feed?{feedOnly:window.__feed}:{}):null;
export const recordedMode=!nowMode&&(!local||new URLSearchParams(location.search).get('replay')==='1');
const replay=createRecordedTransport(recordings);
export const councilFetch=(path,options)=>nowMode?now.fetch(path,options):recordedMode?replay(path,options):fetch(path,options);
