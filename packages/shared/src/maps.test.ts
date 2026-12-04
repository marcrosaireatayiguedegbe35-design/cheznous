import { describe, expect, it } from 'vitest';
import { coordsFromMapsUrl, directionsUrl, distanceKm, isMapsUrl, isShortMapsLink } from './maps';

describe('liens Google Maps', () => {
  it('accepte uniquement les hôtes Google Maps en https', () => {
    expect(isMapsUrl('https://www.google.com/maps/place/X/@6.3654,2.4183,17z')).toBe(true);
    expect(isMapsUrl('https://maps.app.goo.gl/abc123')).toBe(true);
    expect(isMapsUrl('http://www.google.com/maps/@6.3,2.4,17z')).toBe(false);
    expect(isMapsUrl('https://evil.example/maps/@6.3,2.4,17z')).toBe(false);
    expect(isMapsUrl('https://www.google.com/search?q=6.3,2.4')).toBe(false);
    expect(isMapsUrl('javascript:alert(1)')).toBe(false);
  });
  it('repère les liens courts', () => {
    expect(isShortMapsLink('https://maps.app.goo.gl/abc')).toBe(true);
    expect(isShortMapsLink('https://www.google.com/maps/@6,2,17z')).toBe(false);
  });
  it('extrait les coordonnées (lieu prioritaire sur la vue)', () => {
    expect(
      coordsFromMapsUrl(
        'https://www.google.com/maps/place/Cotonou/@6.40,2.41,15z/data=!3d6.3654!4d2.4183',
      ),
    ).toEqual({ lat: 6.3654, lng: 2.4183 });
    expect(coordsFromMapsUrl('https://www.google.com/maps/@6.3654,2.4183,17z')).toEqual({
      lat: 6.3654,
      lng: 2.4183,
    });
    expect(coordsFromMapsUrl('https://www.google.com/maps?q=6.3654,2.4183')).toEqual({
      lat: 6.3654,
      lng: 2.4183,
    });
    expect(coordsFromMapsUrl('https://maps.google.com/?ll=-6.1,2.4')).toEqual({
      lat: -6.1,
      lng: 2.4,
    });
  });
  it('refuse sans coordonnées ou hors plage', () => {
    expect(coordsFromMapsUrl('https://www.google.com/maps/place/Cotonou')).toBeNull();
    expect(coordsFromMapsUrl('https://www.google.com/maps/@96.0,2.4,17z')).toBeNull();
  });
  it('calcule distance et itinéraire depuis une position', () => {
    const d = distanceKm({ lat: 6.3654, lng: 2.4183 }, { lat: 6.4225, lng: 2.343 });
    expect(d).toBeGreaterThan(9);
    expect(d).toBeLessThan(11);
    expect(directionsUrl({ lat: 1, lng: 2 }, { lat: 3, lng: 4 })).toContain(
      'origin=3,4&destination=1,2',
    );
  });
});
