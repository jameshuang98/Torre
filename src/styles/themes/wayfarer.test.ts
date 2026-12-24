import { expect, it } from 'vitest';
import { FLOORS } from '../../ascent/floors';
import css from './wayfarer.css?raw';

it.each(FLOORS.map((floor) => floor.number))('the map has a place for floor %i', (number) => {
  expect(css).toMatch(new RegExp(`\\.tower__floor:nth-child\\(${number}\\)\\s*\\{\\s*left: [\\d.]+%;\\s*top: [\\d.]+%;`));
});
