import { useFilePreview } from '../hooks/useFilePreview';
import { formatFileSize } from '../utils/filePreview';
import { FilePreviewPane } from './FilePreviewPane';

/** Look at a file from this device without adding it to the records. */
export function LocalFileViewer() {
  const { previewFile, handlePreviewFile } = useFilePreview();
  return (
    <div className="grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
      <div className="rounded-md border border-dashed border-gray-300 p-4">
        <label className="block text-sm font-medium text-gray-700">
          Choose a file
          <input
            type="file"
            accept=".pdf,.txt,.md,.csv,.json,image/*,application/pdf,text/*,application/json"
            onChange={(event) => handlePreviewFile(event.target.files?.[0])}
            className="mt-2 block w-full text-sm text-gray-700 file:me-3 file:rounded-md file:border-0 file:bg-primary file:px-3 file:py-2 file:text-sm file:font-semibold file:text-white hover:file:bg-primary-700"
          />
        </label>
        {previewFile ? (
          <dl className="mt-4 space-y-2 text-sm">
            <div>
              <dt className="font-medium text-gray-900">Name</dt>
              <dd className="break-words text-gray-600">{previewFile.name}</dd>
            </div>
            <div>
              <dt className="font-medium text-gray-900">Type</dt>
              <dd className="text-gray-600">{previewFile.type}</dd>
            </div>
            <div>
              <dt className="font-medium text-gray-900">Size</dt>
              <dd className="text-gray-600">
                {formatFileSize(previewFile.size)}
              </dd>
            </div>
          </dl>
        ) : (
          <p className="mt-4 text-sm text-gray-500">
            Files you open stay on this device. Nothing is uploaded.
          </p>
        )}
      </div>
      {previewFile ? <FilePreviewPane file={previewFile} /> : null}
    </div>
  );
}
