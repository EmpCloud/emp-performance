import {afterEach, describe, expect, it, vi} from 'vitest';
import {formatDate} from './utils';

describe('localized calendar dates',()=>{
 const previousTimezone=process.env.TZ;
 afterEach(()=>{process.env.TZ=previousTimezone;});
 it('preserves a date-only value in a timezone behind UTC',()=>{
  process.env.TZ='America/Los_Angeles';
  vi.stubGlobal('document',{documentElement:{lang:'es'}});
  expect(formatDate('2026-12-14')).toBe(new Intl.DateTimeFormat('es',{day:'2-digit',month:'short',year:'numeric'}).format(new Date(2026,11,14)));
 });
 it('respects an explicit locale for timestamp values',()=>{
  vi.stubGlobal('document',{documentElement:{lang:'en'}});
  const value=new Date('2026-12-14T12:00:00Z');
  expect(formatDate(value,'de')).toBe(new Intl.DateTimeFormat('de',{day:'2-digit',month:'short',year:'numeric'}).format(value));
 });
});
