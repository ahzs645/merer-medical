import { act, render, screen, waitFor } from '@testing-library/react';

import { CbctViewerDialog } from './CbctViewerDialog';

const mockPutReviewedCase = jest.fn(async () => undefined);
let mockReviewed: { blob: Blob; name: string; mime: string } | undefined;

jest.mock('../../../shared/storage/fileStore', () => ({
  ...jest.requireActual('../../../shared/storage/fileStore'),
  getFileSetAsFiles: async () => [new File(['x'], 'IM1.dcm')],
  getReviewedCase: async () => mockReviewed,
  putReviewedCase: (...args: unknown[]) => mockPutReviewedCase(...(args as [])),
}));
jest.mock('../../../app/providers/LocalConfigProvider', () => ({
  useUpdateLocalConfig: () => jest.fn(),
}));
jest.mock('../utils/cbctViewerUrl', () => ({
  useCbctViewerUrl: () => ({
    url: 'https://mere.example/cbcter/',
    bundled: true,
  }),
}));
jest.mock('../../../shared/hooks/useCloseOnBack', () => ({
  useCloseOnBack: () => undefined,
}));

const fileSet = {
  id: 'set-1',
  kind: 'dicom' as const,
  label: 'CBCT',
  count: 1,
  totalSize: 1,
  sample: ['IM1.dcm'],
};

async function open(onClose = jest.fn()) {
  render(<CbctViewerDialog fileSet={fileSet} onClose={onClose} />);
  const frame = (await screen.findByTitle('CBCT viewer')) as HTMLIFrameElement;
  const viewer = frame.contentWindow as Window;
  const posted = jest
    .spyOn(viewer, 'postMessage')
    .mockImplementation(() => undefined);
  const say = (data: object, origin = 'https://mere.example') =>
    act(async () => {
      window.dispatchEvent(
        new MessageEvent('message', {
          data: { protocol: 1, ...data },
          origin,
          source: viewer,
        }),
      );
    });
  return { posted, say, onClose };
}

describe('CbctViewerDialog', () => {
  beforeEach(() => {
    mockReviewed = undefined;
    mockPutReviewedCase.mockClear();
  });

  it('sends the scan and offers to keep the reviewed copy', async () => {
    const { posted, say } = await open();
    await say({ type: 'cbcter:ready' });
    expect(posted).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'cbcter:scan-folder',
        host: { name: 'Mere', save: true, close: true },
        entries: [expect.objectContaining({ name: 'IM1.dcm' })],
      }),
      'https://mere.example',
    );
  });

  it('stores a saved case with the scan and answers the viewer', async () => {
    const { posted, say } = await open();
    const file = new File(['case'], 'scan.cbct.zip');
    await say({ type: 'cbcter:save', id: 'a', file }, 'https://evil.example');
    expect(mockPutReviewedCase).not.toHaveBeenCalled();
    await say({ type: 'cbcter:save', id: 'a', file });
    expect(mockPutReviewedCase).toHaveBeenCalledWith('set-1', file);
    await waitFor(() =>
      expect(posted).toHaveBeenCalledWith(
        { protocol: 1, type: 'cbcter:save-result', id: 'a', ok: true },
        'https://mere.example',
      ),
    );
  });

  it('tells the viewer when storing failed', async () => {
    mockPutReviewedCase.mockRejectedValueOnce(new Error('disk'));
    const { posted, say } = await open();
    await say({ type: 'cbcter:save', id: 'b', file: new File(['c'], 'c') });
    expect(posted).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'b', ok: false }),
      'https://mere.example',
    );
  });

  it('opens the reviewed copy, and closes when the viewer asks', async () => {
    mockReviewed = {
      blob: new Blob(['case']),
      name: 'scan.cbct.zip',
      mime: 'application/zip',
    };
    const { posted, say, onClose } = await open();
    await say({ type: 'cbcter:ready' });
    expect(posted.mock.calls[0][0]).toMatchObject({
      entries: [{ name: 'scan.cbct.zip' }],
    });
    // Throws when the button is missing.
    screen.getByRole('button', { name: 'Open original scan' });
    await say({ type: 'cbcter:close' });
    expect(onClose).toHaveBeenCalled();
  });
});
