// const { S3Client, PutObjectCommand, DeleteObjectCommand, ListObjectsV2Command } = require('@aws-sdk/client-s3');

// /* Cloudflare R2 storage for mobile image uploads (19-12-2026).

//    Same bucket the ERP serves catalogue images from (IMAGE_BASE_URL, public
//    r2.dev). Keys follow the bucket's existing layout:

//      staff : images/<prefix>/<barcode>.jpg            e.g. images/7A/7A1000.jpg
//              (a new staff photo overwrites it - the staff photo is replaced)
//      e-com : images/ecom/<prefix>/<barcode>_<n>.jpg   e.g. images/ecom/7A/7A1000_1.jpg
//              (n = 1..6, never overwritten)

//    <prefix> is the barcode's leading digits + letters: 7A1000 -> 7A,
//    18A6666 -> 18A, MB123 -> MB. R2 "folders" are only key prefixes, so a new
//    folder such as 18A/ appears automatically with its first file.

//    Settings come from backend/.env: R2_ENDPOINT, R2_ACCESS_KEY_ID,
//    R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME, IMAGE_BASE_URL. */

// let client = null;

// function config() {
//   return {
//     endpoint: String(process.env.R2_ENDPOINT || '').trim(),
//     accessKeyId: String(process.env.R2_ACCESS_KEY_ID || '').trim(),
//     secretAccessKey: String(process.env.R2_SECRET_ACCESS_KEY || '').trim(),
//     bucket: String(process.env.R2_BUCKET_NAME || '').trim(),
//     publicBase: String(process.env.IMAGE_BASE_URL || '').trim().replace(/\/+$/, ''),
//   };
// }

// function r2Configured() {
//   const c = config();
//   return Boolean(c.endpoint && c.accessKeyId && c.secretAccessKey && c.bucket && c.publicBase);
// }

// function getClient() {
//   if (client) return client;
//   const c = config();
//   if (!r2Configured()) {
//     throw new Error('Image storage (Cloudflare R2) is not configured on the server.');
//   }
//   client = new S3Client({
//     region: 'auto',
//     endpoint: c.endpoint,
//     credentials: { accessKeyId: c.accessKeyId, secretAccessKey: c.secretAccessKey },
//   });
//   return client;
// }

// /* barcode as a safe file name: upper case, letters / digits / - _ only */
// function cleanBarcode(barcode) {
//   return String(barcode || '').trim().toUpperCase().replace(/[^A-Z0-9_-]+/g, '');
// }

// /* 7A1000 -> 7A, 18A6666 -> 18A, MB123 -> MB; anything else -> OTHER */
// function folderOf(barcode) {
//   const m = cleanBarcode(barcode).match(/^(\d*[A-Z]+)/);
//   return m ? m[1] : 'OTHER';
// }

// function extensionOf(mimeType) {
//   const t = String(mimeType || '').toLowerCase();
//   if (t.includes('png')) return '.png';
//   if (t.includes('webp')) return '.webp';
//   return '.jpg';
// }

// function staffImageKey(barcode, mimeType) {
//   const code = cleanBarcode(barcode);
//   return `images/${folderOf(code)}/${code}${extensionOf(mimeType)}`;
// }

// function ecomImageKey(barcode, slot, mimeType) {
//   const code = cleanBarcode(barcode);
//   return `images/ecom/${folderOf(code)}/${code}_${slot}${extensionOf(mimeType)}`;
// }

// /* upload; returns the paths to store on the barcode label */
// async function putImage(key, buffer, mimeType) {
//   const c = config();
//   await getClient().send(new PutObjectCommand({
//     Bucket: c.bucket,
//     Key: key,
//     Body: buffer,
//     ContentType: mimeType || 'image/jpeg',
//     CacheControl: 'no-cache',
//   }));
//   return {
//     filePath: `/${key}`,
//     /* ?v= so phones and the ERP show a replaced photo straight away */
//     imageUrl: `${c.publicBase}/${key}?v=${Date.now()}`,
//   };
// }

// async function deleteImage(key) {
//   const c = config();
//   await getClient().send(new DeleteObjectCommand({ Bucket: c.bucket, Key: key }));
// }

// /* read-only connection check */
// async function listImages(prefix, max = 3) {
//   const c = config();
//   const out = await getClient().send(new ListObjectsV2Command({ Bucket: c.bucket, Prefix: prefix, MaxKeys: max }));
//   return (out.Contents || []).map((o) => o.Key);
// }

// module.exports = {
//   r2Configured,
//   cleanBarcode,
//   folderOf,
//   staffImageKey,
//   ecomImageKey,
//   putImage,
//   deleteImage,
//   listImages,
// };





const { S3Client, PutObjectCommand, DeleteObjectCommand, ListObjectsV2Command } = require('@aws-sdk/client-s3');

/* Cloudflare R2 storage for mobile image uploads (19-12-2026).

   Same bucket the ERP serves catalogue images from (IMAGE_BASE_URL, public
   r2.dev). Keys follow the bucket's existing layout:

     staff : images/<prefix>/<barcode>.jpg            e.g. images/7A/7A1000.jpg
             (a new staff photo overwrites it - the staff photo is replaced)
     e-com : images/<prefix>/<barcode>_<n>.jpg        e.g. images/7A/7A1000_1.jpg
             (n = 1..6, never overwritten; was images/ecom/<prefix>/... until 31-12-2026)

   <prefix> is the barcode's leading digits + letters: 7A1000 -> 7A,
   18A6666 -> 18A, MB123 -> MB. R2 "folders" are only key prefixes, so a new
   folder such as 18A/ appears automatically with its first file.

   Settings come from backend/.env: R2_ENDPOINT, R2_ACCESS_KEY_ID,
   R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME, IMAGE_BASE_URL. */

let client = null;

function config() {
  return {
    endpoint: String(process.env.R2_ENDPOINT || '').trim(),
    accessKeyId: String(process.env.R2_ACCESS_KEY_ID || '').trim(),
    secretAccessKey: String(process.env.R2_SECRET_ACCESS_KEY || '').trim(),
    bucket: String(process.env.R2_BUCKET_NAME || '').trim(),
    publicBase: String(process.env.IMAGE_BASE_URL || '').trim().replace(/\/+$/, ''),
  };
}

function r2Configured() {
  const c = config();
  return Boolean(c.endpoint && c.accessKeyId && c.secretAccessKey && c.bucket && c.publicBase);
}

function getClient() {
  if (client) return client;
  const c = config();
  if (!r2Configured()) {
    throw new Error('Image storage (Cloudflare R2) is not configured on the server.');
  }
  client = new S3Client({
    region: 'auto',
    endpoint: c.endpoint,
    credentials: { accessKeyId: c.accessKeyId, secretAccessKey: c.secretAccessKey },
  });
  return client;
}

/* barcode as a safe file name: upper case, letters / digits / - _ only */
function cleanBarcode(barcode) {
  return String(barcode || '').trim().toUpperCase().replace(/[^A-Z0-9_-]+/g, '');
}

/* 7A1000 -> 7A, 18A6666 -> 18A, MB123 -> MB; anything else -> OTHER */
function folderOf(barcode) {
  const m = cleanBarcode(barcode).match(/^(\d*[A-Z]+)/);
  return m ? m[1] : 'OTHER';
}

function extensionOf(mimeType) {
  const t = String(mimeType || '').toLowerCase();
  if (t.includes('png')) return '.png';
  if (t.includes('webp')) return '.webp';
  return '.jpg';
}

function staffImageKey(barcode, mimeType) {
  const code = cleanBarcode(barcode);
  return `images/${folderOf(code)}/${code}${extensionOf(mimeType)}`;
}

/* function ecomImageKey(barcode, slot, mimeType) {
  const code = cleanBarcode(barcode);
  return `images/ecom/${folderOf(code)}/${code}_${slot}${extensionOf(mimeType)}`;
} */

/* e-com photos go in the same folder as the staff photo (user, 31-12-2026):
   images/7A/7A2479_1.jpg - no separate ecom/ folder. The _<n> suffix keeps
   them apart from the staff photo images/7A/7A2479.jpg. Photos uploaded
   before this stay under images/ecom/ and keep working (their saved URLs). */
function ecomImageKey(barcode, slot, mimeType) {
  const code = cleanBarcode(barcode);
  return `images/${folderOf(code)}/${code}_${slot}${extensionOf(mimeType)}`;
}

/* upload; returns the paths to store on the barcode label */
async function putImage(key, buffer, mimeType) {
  const c = config();
  await getClient().send(new PutObjectCommand({
    Bucket: c.bucket,
    Key: key,
    Body: buffer,
    ContentType: mimeType || 'image/jpeg',
    CacheControl: 'no-cache',
  }));
  return {
    filePath: `/${key}`,
    /* ?v= so phones and the ERP show a replaced photo straight away */
    imageUrl: `${c.publicBase}/${key}?v=${Date.now()}`,
  };
}

async function deleteImage(key) {
  const c = config();
  await getClient().send(new DeleteObjectCommand({ Bucket: c.bucket, Key: key }));
}

/* read-only connection check */
async function listImages(prefix, max = 3) {
  const c = config();
  const out = await getClient().send(new ListObjectsV2Command({ Bucket: c.bucket, Prefix: prefix, MaxKeys: max }));
  return (out.Contents || []).map((o) => o.Key);
}

module.exports = {
  r2Configured,
  cleanBarcode,
  folderOf,
  staffImageKey,
  ecomImageKey,
  putImage,
  deleteImage,
  listImages,
};
