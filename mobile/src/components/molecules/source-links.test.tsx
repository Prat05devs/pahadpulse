import { openExternal } from '@/lib/external-link';
import { fireEvent, renderWithProviders } from '@/test/utils';

import { SourceLinks } from './source-links';

jest.mock('@/lib/external-link', () => ({ openExternal: jest.fn() }));

it('lists each publisher once and opens its page', async () => {
  const census = { label: 'Census of India', url: 'https://censusindia.gov.in' };
  const view = await renderWithProviders(<SourceLinks sources={[census, census]} />);
  await fireEvent.press(view.getByLabelText('Census of India'));
  expect(openExternal).toHaveBeenCalledWith('https://censusindia.gov.in');
});
