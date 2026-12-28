// All that the page learns about the program (lib/fly/shell.js reads it). Every function added here is a door: keep them few.
require('electron').contextBridge.exposeInMainWorld('skyloom', { program: true, version: process.versions.electron });
