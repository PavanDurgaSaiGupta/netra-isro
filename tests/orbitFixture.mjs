import {buildSnapshot} from '../scripts/sync-orbits.mjs'
import {FEEDS} from '../src/services/snapshot.ts'

const header = 'OBJECT_NAME,OBJECT_ID,EPOCH,MEAN_MOTION,ECCENTRICITY,INCLINATION,RA_OF_ASC_NODE,ARG_OF_PERICENTER,MEAN_ANOMALY,EPHEMERIS_TYPE,CLASSIFICATION_TYPE,NORAD_CAT_ID,ELEMENT_SET_NO,REV_AT_EPOCH,BSTAR,MEAN_MOTION_DOT,MEAN_MOTION_DDOT'
export const now = Date.parse('2026-04-01T12:00:00Z')
const row = (name,id,hour='10') => [name,'2020-001A','2026-04-01T'+hour+':00:00.000000',15.51,.0004,51.64,92,114,160,0,'U',id,999,501,0,0,0].join(',')
export const csv = Object.fromEntries(FEEDS.map((group,i)=>[group,header+'\n'+row('CLOUD DEB',31001+i)]))
csv.active = [header,row('ISS (ZARYA)',25544),row('EOS-05',100607,'11'),row('EOS-05',100607),
  ...Array.from({length:8},(_,i)=>row('GSAT-'+i,40001+i)),
  row('IRNSS-1',42000),row('NAVSTAR 20',42001),row('GSAT123 (GALILEO)',42002),row('BEIDOU 3',42003),
  row('GSAT-invalid',0)].join('\n')
export const snapshot = buildSnapshot(csv,now,now)
