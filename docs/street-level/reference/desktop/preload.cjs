// All that the page learns about the program. Every function added here is a door: keep them few.
require('electron').contextBridge.exposeInMainWorld('skyloom', { program: true });
