/** @jest-environment node */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decode } from '@msgpack/msgpack';
import { SUPPORTED_LOCALES } from '../../_lib/locales';

const read = (name: string) => readFileSync(join(__dirname, '..', name));

describe('packed translations', () => {
  // The portal loads the packed files: run `npm run locales:pack` after
  // changing a JSON file.
  it.each(SUPPORTED_LOCALES)('has the texts of %s.json', (locale) => {
    expect(decode(read(`${locale}.msgpack`))).toEqual(
      JSON.parse(read(`${locale}.json`).toString())
    );
  });
});
