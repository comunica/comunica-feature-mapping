import { getLocalFileSize } from '../lib/getLocalFileSizeBrowser';

describe('getLocalFileSize in a browser', () => {
  it('should not know the size of a file', async() => {
    await expect(getLocalFileSize()).resolves.toBeUndefined();
  });
});
