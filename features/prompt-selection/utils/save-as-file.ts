const KEEP_FOR_MS = 10_000;

/** Hand the person a file with this text in it, as a download. */
export function saveAsFile(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Some browsers read the file a moment after the click
  setTimeout(() => URL.revokeObjectURL(url), KEEP_FOR_MS);
}
