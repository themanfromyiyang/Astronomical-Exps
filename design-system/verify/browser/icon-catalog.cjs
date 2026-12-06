const assert = require('node:assert/strict');

async function checkIconCatalog(catalog) {
  await catalog.locator('.icon').first().waitFor();
  assert.equal(await catalog.locator('#icon-count').textContent(), '已登记 802 项');
  const firstIcon = await catalog.locator('.icon').first().textContent();
  await catalog.getByRole('button', { name: '下一页' }).click();
  assert.notEqual(await catalog.locator('.icon').first().textContent(), firstIcon);
  await catalog.getByRole('button', { name: '上一页' }).click();
  assert.equal(await catalog.locator('.icon').first().textContent(), firstIcon);
  await catalog.getByLabel('搜索图标').fill('太阳');
  const sun = catalog.getByRole('button', { name: '太阳 sun', exact: true });
  await sun.click();
  assert.equal(await catalog.locator('#icon-slug').textContent(), 'sun');
  for (const image of await catalog.locator('.duotone img').all()) {
    assert(await image.evaluate(async (img) => { await img.decode(); return img.naturalWidth > 0; }));
  }
  await catalog.getByRole('button', { name: '查看双色规则' }).click();
  assert.equal(await catalog.locator('#icon-rules li:visible').count(), 8);
  await catalog.getByRole('button', { name: '浏览图标样本' }).click();
  await catalog.getByLabel('搜索图标').fill('no-such-kubai-icon');
  assert.equal(await catalog.locator('.icon').count(), 0);
  assert(await catalog.getByRole('button', { name: '下一页' }).isDisabled());
  await catalog.getByLabel('搜索图标').fill('play');
  assert(await catalog.locator('.icon').count() > 0);
}

module.exports = { checkIconCatalog };
