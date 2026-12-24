import { HTTPError } from 'ky';
import {
  buildMapUrl,
  CampingMapError,
  fetchCampingMap,
  fetchMapAvailability
} from '../camping_map';
import { http } from '../http_client';

jest.mock('../http_client', () => ({ http: { get: jest.fn() } }));

const get = http.get as jest.Mock;
const config = {
  apiUrl: 'https://api.test/graphql',
  portalCode: 'P',
  locale: 'nl'
};
const answer = (body: unknown) =>
  get.mockReturnValue({ json: () => Promise.resolve(body) });
const reject = (error: unknown) =>
  get.mockReturnValue({ json: () => Promise.reject(error) });

describe('camping map client', () => {
  it('builds the url on the api origin', () => {
    expect(buildMapUrl(config, 'map', { object_code: 'A' })).toBe(
      'https://api.test/portal_api/v1/accommodations/map?portal_code=P&object_code=A'
    );
  });

  it('fetches the map in the visitor language', async () => {
    answer({ location_id: 1 });
    await expect(fetchCampingMap(config, 'A')).resolves.toEqual({
      location_id: 1
    });
    expect(get).toHaveBeenCalledWith(expect.stringContaining('/map?'), {
      headers: { locale: 'nl' }
    });
  });

  it('fetches the availability of a stay', async () => {
    answer({ spots: [{ id: 'a' }] });
    const stay = {
      arrival: '2027-07-01',
      departure: '2027-07-08',
      persons: 3
    };
    await expect(fetchMapAvailability(config, 5, stay)).resolves.toEqual([
      { id: 'a' }
    ]);
    const url = new URL(get.mock.calls.at(-1)![0]);
    expect(Object.fromEntries(url.searchParams)).toEqual({
      portal_code: 'P',
      location_id: '5',
      starts_at: '2027-07-01',
      ends_at: '2027-07-08',
      persons: '3'
    });

    await fetchMapAvailability(config, 5, { ...stay, currency: 'GBP' });
    expect(get.mock.calls.at(-1)![0]).toContain('currency=GBP');
  });

  it('reports the status of a refused request', async () => {
    const error = Object.create(HTTPError.prototype);
    error.response = { status: 404 };
    reject(error);
    await expect(fetchCampingMap(config, 'A')).rejects.toEqual(
      new CampingMapError(404)
    );
  });

  it('passes other failures on', async () => {
    reject(new TypeError('offline'));
    await expect(fetchCampingMap(config, 'A')).rejects.toThrow('offline');
  });
});
