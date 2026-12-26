import recordings from './council-recordings.json';
import {createRecordedTransport} from './council-replay.js';
const local=['localhost','127.0.0.1','[::1]'].includes(location.hostname);
// Only explicitly local loopback can contact the loopback backend.
// Public hosts ALWAYS show the embedded fixed records, never invoke an API.
export const recordedMode=!local||new URLSearchParams(location.search).get('replay')==='1';
const replay=createRecordedTransport(recordings);
export const councilFetch=(path,options)=>recordedMode?replay(path,options):fetch(path,options);
