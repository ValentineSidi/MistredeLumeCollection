interface CloudinaryConfig {
  cloudinaryCloudName: string;
  cloudinaryUploadPreset: string;
}

let _config: CloudinaryConfig | null = null;

async function getConfig(): Promise<CloudinaryConfig> {
  if (_config) return _config;
  try {
    const { API } = await import("./api");
    const res = await fetch(`${API}/config`);
    _config = await res.json();
    return _config!;
  } catch {
    return { cloudinaryCloudName: "", cloudinaryUploadPreset: "mistredelume" };
  }
}

export async function uploadToCloudinary(file: File, resourceType: "image" | "video" = "image"): Promise<string> {
  const config = await getConfig();
  if (!config.cloudinaryCloudName) {
    throw new Error(
      "Cloudinary not configured. Add CLOUDINARY_CLOUD_NAME to Supabase Edge Function secrets and redeploy."
    );
  }
  const form = new FormData();
  form.append("file", file);
  form.append("upload_preset", config.cloudinaryUploadPreset);
  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${config.cloudinaryCloudName}/${resourceType}/upload`,
    { method: "POST", body: form }
  );
  if (!res.ok) throw new Error("Upload failed. Check that your Cloudinary upload preset is set to Unsigned.");
  const data = await res.json();
  return data.secure_url as string;
}
