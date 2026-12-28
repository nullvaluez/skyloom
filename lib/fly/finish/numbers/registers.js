/**
 * Whose house numbers are shown: the registers of the open shelf (source.js) under terms that let anybody show them, by the name and with the licence its release of
 * December 2026 gives them, read in 47 towns of 40 countries and in 100 suburbs of the United States. There the national register has gaps, and what counties of California and Florida write down is
 * public record by the law of their state. Five more are called proprietary there only because nobody had sorted their terms: Colorado, Los Angeles County, Massachusetts, Minnesota and Oregon
 * say themselves that anybody may use them (read on 28 December 2026, the owner agreed the same day); each is shown under its own words. New York City and some counties keep theirs to themselves. A register that is not in here, or that comes under other terms one day, shows nothing: Australia,
 * Brazil, Canada, Croatia, Denmark, Estonia, Hong Kong, Iceland, Massachusetts, Mexico, Serbia, Singapore, Switzerland and Uruguay call themselves proprietary, and
 * nobody has read their terms yet. In Japan a number means a block, so its registers are not in here either. Left out although their terms are open: Austria, Chile, Colombia, Italy, Portugal and
 * Spain, for in five places each 6 to 48 of 100 single houses had the number of another one, held against the numbers OpenStreetMap has (in those below 0 to 3); and Taiwan, which nobody has
 * held against anything. scripts/gen-credits.mjs writes them into CREDITS.md.
 */
export const REGISTERS = [ // country, its register (a star: every part of it), licence as the release calls it, and the publisher's own terms where that name says nothing
  ['Belgium, Flanders', 'be/vlg/*', 'CC-BY-4.0'], ['Czechia', '\u010c\u00daZK', 'CC-BY-4.0'],
  ['Germany, Baden-W\u00fcrttemberg', 'de/bw/statewide', 'DL-DE-BY-2.0'], ['Germany, Berlin', 'de/berlin', 'DL-DE-ZERO-2.0'], ['Germany, Hamburg', 'de/hh/statewide', 'DL-DE-BY-2.0'], ['Finland', 'fi/countrywide-fi', 'CC-BY-4.0'], ['France', 'fr/*', 'etalab-2.0'],
  ['Latvia', 'lv/countrywide', 'CC-BY-4.0'], ['Lithuania', 'lt/countrywide', 'CC-BY-4.0'], ['Luxembourg', 'lu/countrywide', 'CC0-1.0'], ['Netherlands', 'BAG Light', 'CC0-1.0'], ['New Zealand', 'nz/countrywide', 'CC-BY-4.0'],
  ['Norway', 'no/countrywide', 'CC-BY-4.0'], ['Poland, Ma\u0142opolska', 'pl/malopolskie', 'LicenseRef-Public-Domain-PL-Geodesy-Law'], ['Slovakia', 'sk/countrywide', 'CC0-1.0'], ['Slovenia', 'GURS', 'CC-BY-4.0'],
  ['United States', 'National Address Database', 'LicenseRef-Public-Domain-US'],
  ['United States, California', 'us/ca/*', 'LicenseRef-Public-Domain-US-CA-Law'], ['United States, Florida', 'us/fl/*', 'LicenseRef-Public-Domain-US-FL-Law'], ['United States, Fresno County, California', 'us/ca/fresno', 'CC0-1.0'], ['United States, San Francisco', 'us/ca/san_francisco', 'PDDL-1.0'],
  ['United States, Hillsborough County, Florida', 'us/fl/hillsborough', 'CC-BY-4.0'], ['United States, Ada County, Idaho', 'us/id/ada', 'CC-BY-4.0'],
  ['United States, Colorado', 'us/co/statewide', 'LicenseRef-Proprietary', 'own-CO'], ['United States, Los Angeles County, California', 'us/ca/los_angeles', 'LicenseRef-Proprietary', 'own-LA'], ['United States, Massachusetts', 'us/ma/statewide', 'LicenseRef-Proprietary', 'own-MA'],
  ['United States, Minnesota', 'us/mn/statewide', 'LicenseRef-Proprietary', 'own-MN'], ['United States, Oregon', 'us/or/statewide', 'LicenseRef-Proprietary', 'own-OR'],
];
export const LICENCES = {
  'CC-BY-4.0': ['CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'], 'CC0-1.0': ['CC0 1.0', 'https://creativecommons.org/publicdomain/zero/1.0/'], 'DL-DE-BY-2.0': ['Datenlizenz Deutschland Namensnennung 2.0', 'https://www.govdata.de/dl-de/by-2-0'], 'DL-DE-ZERO-2.0': ['Datenlizenz Deutschland Zero 2.0', 'https://www.govdata.de/dl-de/zero-2-0'],
  'etalab-2.0': ['Licence Ouverte 2.0', 'https://www.etalab.gouv.fr/licence-ouverte-open-licence/'], 'LicenseRef-Public-Domain-US': ['public domain', 'https://docs.overturemaps.org/attribution/'], 'LicenseRef-Public-Domain-PL-Geodesy-Law': ['public domain by the Polish law on geodesy', 'https://docs.overturemaps.org/attribution/'],
  'LicenseRef-Public-Domain-US-CA-Law': ['public record by the law of California', 'https://docs.overturemaps.org/attribution/'], 'LicenseRef-Public-Domain-US-FL-Law': ['public record by the law of Florida', 'https://docs.overturemaps.org/attribution/'], 'PDDL-1.0': ['PDDL 1.0', 'https://opendatacommons.org/licenses/pddl/1-0/'],
  'ODbL-1.0': ['ODbL 1.0', 'https://opendatacommons.org/licenses/odbl/1-0/'],
  // What the publishers ask for in return stands in the third place: it is printed as they write it.
  'own-CO': ['free to use with attribution, not to be resold', 'https://www.arcgis.com/home/item.html?id=5adef0b3cdce44c5925be0f6e2c0e3d7', 'State of Colorado Public addresses were accessed on 28 December 2026 from https://gis.colorado.gov/public/rest/services/Address_and_Parcel (by way of Overture Maps)'],
  'own-LA': ['terms of use of the County of Los Angeles: to copy, publish, adapt and use, commercially too', 'https://lacounty.maps.arcgis.com/sharing/rest/content/items/fa47b95a2f704df094cc19b834f4fb07/data', 'County of Los Angeles'],
  'own-MA': ['public records, for anybody and any purpose', 'https://www.arcgis.com/home/item.html?id=c33281538f854507a90351760c3468fc', 'MassGIS (Bureau of Geographic Information), Commonwealth of Massachusetts EOTSS'],
  'own-MN': ['open data, no constraints on access or use', 'https://gisdata.mn.gov/dataset/loc-addresses-open', 'Minnesota Geospatial Information Office (MnGeo) and the counties that take part'],
  'own-OR': ['public data of the GEOHub, no release agreement needed', 'https://geohub.oregon.gov/pages/terms-of-use', 'Oregon 9-1-1 Public Safety Answering Points, Oregon Department of Emergency Management, Oregon Department of Administrative Services'],
};
/** Whose outlines stand under the homes: all of them open. */
export const OUTLINES = [['OpenStreetMap contributors', 'ODbL-1.0'], ['Microsoft ML Buildings', 'ODbL-1.0'], ['Google Open Buildings', 'ODbL-1.0'], ['Esri Community Maps', 'CC-BY-4.0'], ['Instituto Geogr\u00e1fico Nacional (Espa\u00f1a)', 'CC-BY-4.0'], ['doi:10.5281/zenodo.8174931', 'CC-BY-4.0'], ['heights: USGS Lidar', 'LicenseRef-Public-Domain-US']];

/**
 * Counties of the United States that are asked themselves where the national register has no numbers (counties.js, public/finish/numbers/counties.json): the publisher,
 * what of it, what was read of its terms on 28 December 2026 (the owner said yes that day to counties that publish numbers but state none), where, and what it wants said
 * word for word. Those whose words stand against it are not in here. CREDITS.md has a line for each.
 */
export const COUNTIES_CREDIT = [
  ['Albany GIS (Albany-Dougherty County, Georgia)', 'Dougherty County, GA', 'a disclaimer only', 'https://www.arcgis.com/home/item.html?id=9729f520dfab47fab85484908994ef1f', null],
  ['Barrow County Planning (GIS)', 'Barrow County, GA', 'no terms stated', 'https://www.barrowga.org/DocumentCenter/View/777/GIS-Fees-2024-PDF', null],
  ['Barry County, Barry County Central Dispatch', 'Barry County, MI', 'a disclaimer only', 'https://www.arcgis.com/home/item.html?id=f4280c678bf8460abc24a3a82abc60da', null],
  ['Bay County Road Commission', 'Bay County, MI', 'no terms stated', 'https://www.arcgis.com/home/item.html?id=1e85e14971294c4e9d1aa05a6cf788cb', null],
  ['Berrien County, Michigan', 'Berrien County, MI', 'reuse allowed', 'https://gis.berriencountymi.gov/portal/sharing/rest/content/items/f44b278d004641359fa8552b65db867c?f=json', 'Source: Berrien County, Michigan'],
  ['Bulloch County GIS', 'Bulloch County, GA', 'no terms stated', 'https://services6.arcgis.com/XxfLDid4CNOqpdhy/arcgis/rest/services/Bulloch_addresses/FeatureServer/662', null],
  ['Calcasieu Parish Police Jury GIS', 'Calcasieu Parish, LA', 'a disclaimer only', 'https://calcasieu-parish-gis-cppj.hub.arcgis.com/pages/data', null],
  ['Cape Girardeau County, Missouri', 'Cape Girardeau County, MO', 'no terms stated', 'https://services2.arcgis.com/lrno2vk99ZWWXL1M/arcgis/rest/services/Address_Points/FeatureServer/0', null],
  ['Chester County DCIS/GIS', 'Chester County, PA', 'reuse allowed', 'https://www.chesco.org/6069/GIS-Data-Policy', null],
  ['City of Keene, NH', 'City of Keene', 'no terms stated', 'https://granit.unh.edu/pages/contact-us', null],
  ['City of Manchester, NH', 'City of Manchester', 'no terms stated', 'https://granit.unh.edu/pages/contact-us', null],
  ['City of Monroe, Michigan (gis.monroemi.gov)', 'City of Monroe area', 'no terms stated', 'https://gis.monroemi.gov/server/rest/services/Hosted/Address_Points_VIEW/FeatureServer/0', null],
  ['City of Saginaw', 'City of Saginaw', 'no terms stated', 'https://www.sagagis.org/disclaimer', null],
  ['City of Sturgis', 'City of Sturgis', 'a disclaimer only', 'https://www.arcgis.com/home/item.html?id=8d6560c68a084badaa7120f44499075e', null],
  ['Clayton County, Georgia GIS', 'Clayton County, GA', 'no terms stated', 'https://gis.claytoncountyga.gov/server/rest/services/Reference/AddressPoints/MapServer/0', null],
  ['Coastal Regional Commission of Georgia (SEGrass portal)', 'Liberty County, GA', 'no terms stated', 'https://www.coastalrc.ga.gov/gis', null],
  ['Columbia County, Georgia (GIS and Addressing)', 'Columbia County, GA', 'no terms stated', 'https://columbiacountyga.gov/349/Road-Names-Addresses-Mapping', null],
  ['Columbia County, Pennsylvania GIS Department (distributed by PASDA)', 'Columbia County, PA', 'a disclaimer only', 'https://www.pasda.psu.edu/uci/FullMetadataDisplay.aspx?file=ColumbiaCounty_SiteAddressPoints202402.xml', null],
  ['Columbus Consolidated Government', 'Muscogee County, GA', 'a disclaimer only', 'https://columbusga.gov/Terms', null],
  ['Crawford County, Pennsylvania GIS', 'Crawford County, PA', 'reuse allowed', 'https://www.arcgis.com/home/item.html?id=347e3de8d2f34ac5a52e0cd1a67f2d6a', null],
  ['Darlington County, South Carolina', 'Darlington County, SC', 'a disclaimer only', 'https://www.arcgis.com/home/item.html?id=ba9ed72ef058401f82e541f23120ec00', null],
  ['Effingham County Board of Commissioners GIS', 'Effingham County, GA', 'no terms stated', 'https://www.effinghamcounty.org/', null],
  ['Fayette County, Georgia GIS', 'Fayette County, GA', 'no terms stated', 'https://fayettecountyga.gov', null],
  ['Florence County GIS Department', 'Florence County, SC', 'a disclaimer only', 'https://www.arcgis.com/home/item.html?id=064712d1830a4b3dad98ce2572b4cb5b', null],
  ['Georgia Geospatial Information Office (NG911 statewide address points)', 'Newton County, GA', 'a disclaimer only', 'https://gio.ga.gov/disclaimer/', null],
  ['Henry County, Georgia (county ArcGIS server)', 'Henry County, GA', 'no terms stated', 'https://www.henrycountyga.gov/gis', null],
  ['Jackson County, Georgia GIS Department (official 911 addressing)', 'Jackson County, GA', 'no terms stated', 'https://www.jacksoncountygov.com/271/Data-Downloads-Sales', null],
  ['Jefferson County, Idaho (Jefferson GIS)', 'Jefferson County, ID', 'reuse allowed', 'https://www.arcgis.com/home/item.html?id=6af6b3148a1545c689d3129011473639', null],
  ['Jefferson Parish, Louisiana', 'Jefferson Parish, LA', 'a disclaimer only', 'https://flood.jeffparish.net/public', null],
  ['Kalamazoo County, Michigan', 'Kalamazoo County, MI', 'no terms stated', 'https://www.kalcounty.gov/', null],
  ['Kootenai County GIS', 'Kootenai County, ID', 'reuse allowed', 'ftp://ftp.kcgov.us/GISData/Metadata/kcstruc.shp.xml', null],
  ['Lafayette Consolidated Government', 'Lafayette Parish, LA', 'a disclaimer only', 'https://www.lafayettela.gov/business-development/maps-and-gis/disclaimer/', null],
  ['Lancaster County, SC GIS', 'Lancaster County, SC', 'a disclaimer only', 'https://www.arcgis.com/sharing/rest/content/items/86499488e2124bd7b80ded02d20573c1?f=json', null],
  ['Laurens County, Georgia', 'Laurens County, GA', 'no terms stated', 'https://www.laurenscoga.org/disclaimer', null],
  ['Laurens County, South Carolina', 'Laurens County, SC', 'no terms stated', 'https://www.laurenscountygis.org/', null],
  ['Livingston Parish Government', 'Livingston Parish, LA', 'no terms stated', 'https://www.arcgis.com/home/item.html?id=11020a900f554b3ea13d2301e38ea61c', null],
  ['Middle Georgia Regional Commission', 'Houston County, GA', 'no terms stated', 'https://www.arcgis.com/home/item.html?id=c40c689d43ea401bbecee7ea70f9d05f', null],
  ['Midland County GIS Department', 'Midland County, MI', 'no terms stated', 'https://midlandcountymi.gov/GIS', null],
  ['NH GRANIT (University of New Hampshire); data owned by NH Department of Revenue Administration', 'Rockingham County, NH; Grafton County, NH; Belknap County, NH; Hillsborough County, NH; Merrimack County, NH; Strafford County, NH; Cheshire County, NH', 'a disclaimer only', 'https://www.arcgis.com/sharing/rest/content/items/89983c1affc74805b7f5e997e3c1d6e8?f=json', null],
  ['Orangeburg County, South Carolina', 'Orangeburg County, SC', 'no terms stated', 'https://www.arcgis.com/home/item.html?id=10a8336bf0914517bf40bdc8724b7676', null],
  ['Ottawa County GIS (Geospatial Insights & Solutions)', 'Ottawa County, MI', 'reuse allowed', 'https://www.arcgis.com/sharing/rest/content/items/efe5cb49d9a04486a2e4c202e7c0b8b7?f=json', 'Data provided by Ottawa County, Michigan (Geospatial Insights & Solutions)'],
  ['Perry County GIS', 'Perry County, PA', 'a disclaimer only', 'https://perryco.org/departments/gis/', null],
  ['Rapides Area Planning Commission', 'Rapides Parish, LA', 'a disclaimer only', 'https://rapc.info/gis/', null],
  ['Rome-Floyd County GIS', 'Floyd County, GA', 'no terms stated', 'https://www.arcgis.com/home/item.html?id=ad0fa93814104bffa47755b22d710b29', null],
  ['SEMCOG (Southeast Michigan Council of Governments)', 'Wayne County, MI; Washtenaw County, MI; Livingston County, MI; Monroe County, MI; Saint Clair County, MI', 'reuse allowed', 'https://maps-semcog.opendata.arcgis.com/pages/copyright-license-agreement', 'Copyright © 2026 SEMCOG. All Rights Reserved. Reproduction or Use Without Permission is Prohibited.'],
  ['Somerset County, Pennsylvania (hosted by PASDA)', 'Somerset County, PA', 'a disclaimer only', 'https://www.pasda.psu.edu/uci/FullMetadataDisplay.aspx?file=SomersetCountyHouseNumbers202409.xml', null],
  ['Southeast Missouri Regional Planning Commission; data owned by the county and its 911 office', 'Saint Francois County, MO', 'a disclaimer only', 'https://maps.semogis.com/server/rest/services/Region/Public_911/MapServer/info/iteminfo?f=json', null],
  ['St. Tammany Parish Assessor\'s Office and Parish Government GIS Division', 'Saint Tammany Parish, LA', 'a disclaimer only', 'https://www.arcgis.com/home/item.html?id=6ab0f5b358f74e0f9be639ca32953316', null],
  ['Venango County (hosted by PASDA)', 'Venango County, PA', 'a disclaimer only', 'https://www.pasda.psu.edu/uci/FullMetadataDisplay.aspx?file=VenangoParcels202306.xml', null],
  ['Walker County 911', 'Walker County, GA', 'no terms stated', 'https://services7.arcgis.com/tzrZqCyu9DgupjuD/arcgis/rest/services/Parcels/FeatureServer/0', null],
  ['Wayne County Dept. of Planning/GIS (via PASDA)', 'Wayne County, PA', 'reuse allowed', 'https://www.waynecountypa.gov/DocumentCenter/View/10493/Wayne-County-GIS-Data-Terms-of-Use', 'Source: Wayne County, Pennsylvania, Department of Planning/GIS. Geographic information provided for informational purposes only.'],
];
/** What a point of a county says it comes from, where it goes through a tile as the shelf's do (counties.js). */
export const COUNTY = { dataset: 'county register', license: 'county-terms' };

/** May the numbers of a register be shown? */
export const shown = (dataset, licence) => (dataset === COUNTY.dataset && licence === COUNTY.license) || REGISTERS.some(([, name, terms]) => terms === licence && (name.endsWith('*') ? String(dataset).startsWith(name.slice(0, -1)) : name === dataset));
