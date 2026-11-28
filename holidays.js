/* Calendarios laborales publicados en el BOE. La máscara usa el orden de sus columnas. */
(function (root) {
  'use strict';
  const regions = ["Andalucía","Aragón","Asturias","Illes Balears","Canarias","Cantabria","Castilla-La Mancha","Castilla y León","Cataluña","Extremadura","Galicia","Com. de Madrid","Región Murcia","C. Foral Navarra","País Vasco","La Rioja","Comunitat Valenciana","Ciudad de Ceuta","Ciudad de Melilla"];
  const sources = {"2026":"2025-21667","2027":"2026-21254"};
  const calendars = {
    2026: [
      ["01-01","Año Nuevo",524287],
      ["01-06","Epifanía del Señor",524287],
      ["02-28","Día de Andalucía",1],
      ["03-02","Lunes siguiente al Día de les Illes Balears",8],
      ["03-19","San José",95232],
      ["03-20","Fiesta del Eid Fitr",262144],
      ["04-02","Jueves Santo",458495],
      ["04-03","Viernes Santo",524287],
      ["04-06","Lunes de Pascua",123208],
      ["04-23","San Jorge/Día de Aragón",2],
      ["04-23","Fiesta de Castilla y León",128],
      ["05-01","Fiesta del Trabajo",524287],
      ["05-02","Fiesta de la Comunidad de Madrid",2048],
      ["05-27","Fiesta Sacrificio-Eidul Adha",131072],
      ["05-27","Fiesta Sacrificio-Aid al Adha",262144],
      ["05-30","Día de Canarias",16],
      ["06-04","Corpus Christi",64],
      ["06-09","Día de la Región de Murcia",4096],
      ["06-09","Día de la Rioja",32768],
      ["06-24","San Juan",66816],
      ["07-25","Santiago Apóstol/Día Nacional de Galicia",17408],
      ["07-28","Día de las Instituciones de Cantabria",32],
      ["08-05","Nuestra Señora de África",131072],
      ["08-15","Asunción de la Virgen",524287],
      ["09-02","Día de Ceuta",131072],
      ["09-08","Día de Asturias",4],
      ["09-08","Día de Extremadura",512],
      ["09-11","Fiesta Nacional de Cataluña",256],
      ["09-15","La Bien Aparecida",32],
      ["10-09","Día de la Comunitat Valenciana",65536],
      ["10-12","Fiesta Nacional de España",524287],
      ["11-02","Día siguiente a Todos los Santos",10967],
      ["12-07","Lunes siguiente al Día de la Constitución Española",301735],
      ["12-08","Inmaculada Concepción",524287],
      ["12-25","Natividad del Señor",524287],
      ["12-26","San Esteban",264]
    ],
    2027: [
      ["01-01","Año Nuevo",524287],
      ["01-06","Epifanía del Señor",524287],
      ["03-01","Día de Andalucía",1],
      ["03-01","Día de les Illes Balears",8],
      ["03-10","Fiesta del Eid Fitr",262144],
      ["03-19","San José",80896],
      ["03-25","Jueves Santo",458495],
      ["03-26","Viernes Santo",524287],
      ["03-29","Lunes de Pascua",123144],
      ["04-23","San Jorge/Día de Aragón",2],
      ["04-23","Fiesta de Castilla y León",128],
      ["05-01","Fiesta del Trabajo",524287],
      ["05-17","Día de las Letras Gallegas",1024],
      ["05-17","Eidul Adha-Fiesta Sacrificio",131072],
      ["05-17","Fiesta Sacrificio-Aid Al Adha",262144],
      ["05-27","Corpus Christi",64],
      ["05-31","Día de Castilla-La Mancha",64],
      ["06-09","Día de la Región de Murcia",4096],
      ["06-09","Día de La Rioja",32768],
      ["06-24","Día de San Juan",256],
      ["07-28","Día de las Instituciones de Cantabria",32],
      ["08-05","Nuestra Señora de África",131072],
      ["08-16","Lunes siguiente a asunción de la Virgen",2199],
      ["09-08","Día de Asturias",4],
      ["09-08","Día de Extremadura",512],
      ["09-11","Fiesta Nacional de Cataluña",256],
      ["09-15","La Bien Aparecida",32],
      ["10-07","Aniversario 1er Gobierno Euskadi",16384],
      ["10-09","Día de la Comunitat Valenciana",65536],
      ["10-11","Sustitución 15 de agosto",512],
      ["10-12","Fiesta Nacional de España",524287],
      ["11-01","Todos los Santos",524287],
      ["12-06","Día de la Constitución Española",524287],
      ["12-08","Inmaculada Concepción",524287],
      ["12-25","Natividad del Señor",524287]
    ]
  };
  const islands = {
    'El Hierro': ['09-24', 'Nuestra Señora de los Reyes'],
    'Fuerteventura': ['09-18', 'Nuestra Señora de la Peña', '09-17'],
    'Gran Canaria': ['09-08', 'Nuestra Señora del Pino'],
    'La Gomera': ['10-05', 'Nuestra Señora de Guadalupe', '10-04'],
    'La Palma': ['08-05', 'Nuestra Señora de las Nieves'],
    'Lanzarote y La Graciosa': ['09-15', 'Nuestra Señora de los Volcanes'],
    'Tenerife': ['02-02', 'Virgen de la Candelaria']
  };
  function forRegion(year, region) {
    const island = Object.hasOwn(islands, region) ? islands[region] : null;
    const aran = region === 'Arán';
    const index = regions.indexOf(island ? 'Canarias' : aran ? 'Cataluña' : region);
    if (index < 0 || !Object.hasOwn(calendars, year)) return [];
    const rows = calendars[year].filter(([date, , mask]) => (mask & (1 << index)) &&
      !(aran && date === (Number(year) === 2026 ? '12-26' : '03-29')));
    if (island) rows.push([Number(year) === 2027 && island[2] ? island[2] : island[0], island[1]]);
    if (aran) rows.push(['06-17', 'Fiesta de Arán']);
    return rows.map(([date, label]) => ({ date: year + '-' + date, label }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }
  root.IVORY37Holidays = { regions: regions.concat(Object.keys(islands), 'Arán'), sources, forRegion };
})(typeof window === 'undefined' ? globalThis : window);
