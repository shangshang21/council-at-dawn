import recordings from './council-recordings.json';
import {createRecordedTransport} from './council-replay.js';
import {createNow} from './council-now.js';
const local=['localhost','127.0.0.1','[::1]'].includes(location.hostname);
// Only explicitly local loopback can contact the loopback backend.
// Public hosts ALWAYS show the embedded fixed records, never invoke an API.
export const nowMode=new URLSearchParams(location.search).get('now')==='1';
export const now=nowMode?createNow(window.__feed?{feedOnly:window.__feed}:{}):null;
export const recordedMode=!nowMode&&(!local||new URLSearchParams(location.search).get('replay')==='1');
const replay=createRecordedTransport(recordings);
export const councilFetch=(path,options)=>nowMode?now.fetch(path,options):recordedMode?replay(path,options):fetch(path,options);
