/**
 * Runs while the HTML is parsed (app/page.js), before anything is painted: may this browser show the finish
 * pass's own first words? The same test as lib/fly/finish-line.js, which is not loaded yet.
 */
export const FIRST_PAINT = `try{var q=new URLSearchParams(location.search).getAll('flags').join(',').toUpperCase().split(',');
if(!/^(low|medium)$/.test(localStorage.getItem('fly-quality-tier'))&&!matchMedia('(pointer: coarse)').matches&&q.indexOf('-FINISH_SCREENS')<0)document.documentElement.setAttribute('data-finish-words','')}catch(e){}`;
