// Library: search, side filter, studying a line, a trap, and the saved repertoire.
export default async function (t) {
  const cards = () => t.read(() => [...document.querySelectorAll('.opening-card .card__title')].map((e) => e.textContent));

  await t.goto('/');
  await t.click('link', 'Library');
  await t.expect('all openings are listed', async () => (await cards()).length >= 5);

  await t.fill('searchbox', 'Search openings', 'caro kann');
  await t.expect('search ignores the hyphen and finds only the Caro-Kann', async () => {
    const names = await cards();
    return names.length === 1 && names[0] === 'Caro-Kann Defense';
  });
  await t.fill('searchbox', 'Search openings', 'zzzz');
  await t.expectText('No openings match that search.');
  await t.fill('searchbox', 'Search openings', 'queens gambit');
  await t.click('button', 'As White');
  await t.expectText('No openings match that search.');
  await t.click('button', 'As Black');
  await t.expect('the side filter keeps an opening you play as Black', async () => (await cards()).length === 1);
  await t.snap('1-filtered');

  await t.goto('/library/italian-game');
  await t.expectText('Starting position', '.study__panel');
  await t.press('ArrowRight');
  await t.expectText('1. e4', '.panel__subtitle');
  await t.expectText('Grab the center', '.note');
  await t.snap('2-study');
  await t.click('button', 'Show me');
  await t.expectText('This trap is set against you', '.study__panel');
  await t.expect('the address names the trap line', () => t.read(() => new URLSearchParams(location.search).has('line')));

  await t.click('button', '+ Add to repertoire');
  await t.expectText('✓ In your repertoire');
  await t.expect('the repertoire is saved', async () => (await t.stored('torre:repertoire:v1'))?.includes('italian-game'));
  await t.reload();
  await t.expectText('✓ In your repertoire');
  await t.click('link', '← Library');
  await t.expectText('In repertoire', '.opening-card .tag--accent');
  await t.snap('3-repertoire');
}
