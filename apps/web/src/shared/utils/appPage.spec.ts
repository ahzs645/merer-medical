import { isAppPage } from './appPage';

describe('isAppPage', () => {
  it.each([
    ['/', true],
    ['/records/medications', true],
    ['/records/new?type=allergyintolerance', true],
    ['/epic/callback?code=abc', true],
    // An id with a dot is still a page.
    ['/records/documents/urn.oid.1.2.840', true],
    ['/api/v1/onpatient/callback?code=abc', false],
    ['/api/proxy', false],
    ['/assets/drug-allergy/drug-allergy.json', false],
    ['/docs', false],
    ['/docs/guides/install/', false],
    ['/cbcter/', false],
    ['/cbcter/?embed=1', false],
    ['/manifest.json', false],
    ['/service-worker.js', false],
    // Only the folder itself, not a page that starts the same way.
    ['/apiary', true],
  ])('%s → %s', (path, expected) => {
    for (const scope of ['https://a.test/', 'https://a.test/mere/']) {
      const url = new URL(`.${path}`, scope);
      expect(isAppPage(url, scope)).toBe(expected);
    }
  });

  it('leaves the rest of the site alone', () => {
    expect(
      isAppPage(new URL('https://a.test/blog'), 'https://a.test/mere/'),
    ).toBe(false);
  });
});
