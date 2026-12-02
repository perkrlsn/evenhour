// Small dataset in the compact data/cities.json format, shared by tests.
import type { CityData } from './shards.ts';

export const FIXTURE: CityData = {
  tz: ['Europe/Stockholm', 'America/Los_Angeles', 'America/New_York', 'Europe/Paris', 'America/Chicago', 'Europe/London', 'Europe/Warsaw', 'Europe/Madrid'],
  admin: ['Västra Götaland', 'Skåne', 'Oregon', 'Maine', 'Île-de-France', 'Texas', 'New York', 'England', 'Stockholm', 'Łódź'],
  rows: [
    'Gothenburg||SE|0|57.71|11.97|0|608462|goteborg;gothembourg',
    'Malmö|Malmo|SE|1|55.60|13.00|0|300000|',
    'Portland||US|2|45.52|-122.68|1|650000|',
    'Portland||US|3|43.66|-70.26|2|68000|',
    'Paris||FR|4|48.86|2.35|3|2100000|',
    'Paris||US|5|33.66|-95.55|4|25000|',
    'New York||US|6|40.71|-74.01|2|8000000|',
    'Newcastle||GB|7|54.97|-1.61|5|300000|',
    'Stockholm||SE|8|59.33|18.07|0|975000|',
    'Łódź|Lodz|PL|9|51.77|19.46|6|680000|',
    'Saint-Étienne||FR||45.43|4.39|3|170000|',
    'A Coruña|A Coruna|ES||43.37|-8.40|7|250000|'
  ].join('\n')
};
