import api from "../services/api";

// With responseType "blob", an error body arrives as a Blob too, so read the server's message out of it.
async function readError(err) {
  const data = err.response?.data;
  if (data instanceof Blob) {
    try {
      return JSON.parse(await data.text()).message || "Download failed";
    } catch {
      return "Download failed";
    }
  }
  return err.response?.data?.message || err.message || "Download failed";
}

// Downloads a report from the API (needs the login token, so a plain link will not work).
// Throws an Error with a readable message when it fails.
export async function downloadReport(path, params, fileName) {
  try {
    const res = await api.get(path, { params, responseType: "blob" });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (err) {
    throw new Error(await readError(err));
  }
}