// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

// Draw a multiplayer map the way the game lights it, more or less.
//
// The bundles in public/hero/maps/ are made from an Unlinker dump of each
// map by convert.py, the hero converter, which is where their format is
// described. These maps get their look from the lighting baked into their
// lightmaps, so world surfaces take their light from those: the baked
// light, plus the sun masked by how much of it the primary lightmap says
// reaches each texel. Static models have no lightmap, and the best we can
// do for them is an ambient term and an unshadowed sun.
//
// Note that this is why we write our own shaders. The stock three.js
// materials have no notion of the game's two-part lightmaps.
//

import * as THREE from 'three';
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js';

// The one vertex shader for every kind of surface. uvScroll moves the
// scrolling layers along. Each vertex says which layer of the group's
// color map array it samples and the tint of its material, both in mat
// (see convert.py).
//
const vert = `
  attribute vec2 uv1;
  attribute vec4 mat;
  uniform vec2 uvScroll;
  varying vec2 vUv;
  varying vec2 vLm;
  varying float vLayer;
  varying vec3 vTint;
  varying vec3 vNormal;
  varying vec3 vWorld;
  void main () {
    vUv = uv + uvScroll;
    vLm = uv1;
    vLayer = mat.x * 255.0;
    vTint = mat.yzw;
    vNormal = normal;
    vec4 w = modelMatrix * vec4 (position, 1.0);
    vWorld = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

// The one fragment shader for every kind of surface, specialized with
// defines (see create_scene()).
//
const frag = `
  uniform sampler2DArray map;
  uniform sampler2D lm;
  uniform vec3 sunDir;
  uniform vec3 sunColor;
  uniform vec3 ambient;
  uniform float lmScale;
  uniform float sunScale;
  uniform float modelLight;
  uniform vec3 fogColor;
  uniform vec3 fogSunColor;
  uniform float fogDensity;
  uniform float fogHeight;
  uniform float opacity;
  varying vec2 vUv;
  varying vec2 vLm;
  varying float vLayer;
  varying vec3 vTint;
  varying vec3 vNormal;
  varying vec3 vWorld;

  void main () {
    // Note that the layer, though the same at every vertex of a triangle,
    // arrives interpolated, and so only nearly a whole number.
    //
    vec4 c = texture (map, vec3 (vUv, floor (vLayer + 0.5)));
    #ifdef CUTOUT
      // Turn the alpha test into a ramp one pixel wide, which alpha to
      // coverage then turns into partial coverage of the edge. With a hard
      // test at 0.5, distant foliage shimmers and breaks up into speckle as
      // the camera moves.
      //
      // Without multisampling there is no coverage to pass it on as, so we
      // fall back to the hard test.
      //
      #ifdef ALPHA_TEST
        if (c.a < 0.5) discard;
        c.a = 1.0;
      #else
        c.a = clamp ((c.a - 0.5) / max (fwidth (c.a), 1e-4) + 0.5, 0.0, 1.0);
        if (c.a < 0.01) discard;
      #endif
    #endif
    vec3 albedo = c.rgb * vTint;

    // We draw both sides of every surface, so flip the normal for back
    // faces.
    //
    vec3 n = normalize (vNormal);
    if (!gl_FrontFacing) n = -n;
    float ndl = max (dot (n, sunDir), 0.0);

    #if defined (LIGHTMAP)
      // The lightmap holds the baked light other than the sun, at half
      // scale to fit in eight bits, and in its alpha how much of the sun
      // reaches the texel.
      //
      vec4 l = texture2D (lm, vLm);
      vec3 light = l.rgb * 2.0 * lmScale + sunColor * (l.a * ndl * sunScale);
    #elif defined (UNLIT)
      vec3 light = vec3 (1.0);
    #else
      // Models get an ambient term that is a bit brighter facing up, which
      // reads as light from the sky, and the sun at reduced strength to
      // make up for having no shadows.
      //
      vec3 light = (ambient * (0.75 + 0.25 * n.y) + sunColor * (ndl * sunScale * 0.6)) * modelLight;
    #endif

    vec3 col = albedo * light;
    #ifdef MULTIPLY
      // A multiply decal's color is what it scales the surface under it
      // by, so it takes no light of its own.
      //
      col = c.rgb;
    #endif

    // Fog grows with distance and thins out with height, so that tall
    // buildings and hills stay readable against the sky.
    //
    vec3 ray = vWorld - cameraPosition;
    float d = length (ray);
    float h = exp (-max (vWorld.y - fogHeight, 0.0) * 0.004);
    float f = 1.0 - exp (-d * fogDensity * mix (0.35, 1.0, h));

    // Tint the haze towards fogSunColor as we look towards the sun, the
    // way sunlit air glows.
    //
    vec3 haze = mix (fogColor, fogSunColor, pow (max (dot (ray / d, sunDir), 0.0), 6.0));

    // Fog each kind towards what makes it disappear into the haze. A
    // multiply decal fades towards white, which leaves the surface under
    // it alone, and an additive layer fades towards adding nothing.
    // Cutouts pass their coverage on as alpha.
    //
    #ifdef MULTIPLY
      col = mix (col, vec3 (1.0), f);
      gl_FragColor = vec4 (col, 1.0);
    #elif defined (ADDITIVE)
      gl_FragColor = vec4 (col * c.a * (1.0 - f) * opacity, 1.0);
    #elif defined (CUTOUT)
      col = mix (col, haze, f);
      gl_FragColor = vec4 (col, c.a);
    #else
      col = mix (col, haze, f);
      gl_FragColor = vec4 (col, c.a * opacity);
    #endif

    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// The sky sphere's vertex shader. Writing w as z puts every fragment on
// the far plane.
//
const sky_vert = `
  varying vec3 vDir;
  void main () {
    vDir = position;
    vec4 p = projectionMatrix * modelViewMatrix * vec4 (position, 1.0);
    gl_Position = p.xyww;
  }
`;

const sky_frag = `
  uniform sampler2D sky;
  uniform float yaw;
  uniform float exposure;
  uniform float skyFog;
  uniform vec3 fogColor;
  uniform vec3 fogSunColor;
  uniform vec3 sunDir;
  varying vec3 vDir;
  void main () {
    vec3 d = normalize (vDir);

    // Turn the direction back into game space (Z up), which is where
    // convert.py built the panorama.
    //
    vec3 g = vec3 (d.x, -d.z, d.y);
    float lon = atan (g.y, g.x) + yaw;
    float lat = asin (clamp (g.z, -1.0, 1.0));
    vec2 uv = vec2 (lon / 6.2831853 + 0.5, 0.5 - lat / 3.1415927);
    vec3 col = texture2D (sky, uv).rgb * exposure;

    // On open maps the terrain ends where the ground painted into the
    // panorama begins, and the two don't line up. We hide the seam by
    // fading the sky near and below the horizon into the same haze as the
    // surfaces there. skyFog says how much, with 0 for maps that have no
    // seam.
    //
    vec3 haze = mix (fogColor, fogSunColor, pow (max (dot (d, sunDir), 0.0), 6.0));
    col = mix (col, haze, skyFog * (1.0 - smoothstep (-0.02, 0.2, d.y)));

    gl_FragColor = vec4 (col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Draw the opaque kinds first and then the ones that blend over them, with
// the additive glows last. convert.py stores the groups in the same order.
//
const order =
{
  opaque:   0,
  unlit:    1,
  cutout:   2,
  water:    3,
  multiply: 4,
  blend:    5,
  cloud:    6,
  add:      7
};

// The shader variant of each kind (see frag), on top of LIGHTMAP for a
// group with a lightmap. Water goes down the unlit path since convert.py
// gives it a flat color.
//
const variants =
{
  cutout:   ['CUTOUT'],
  unlit:    ['UNLIT'],
  water:    ['UNLIT'],
  multiply: ['MULTIPLY'],
  add:      ['UNLIT', 'ADDITIVE']
};

// The blending of the kinds that draw over others. None of them writes
// depth, so they never hide what comes after them. A multiply decal scales
// what is under it by its color and an additive layer adds to it.
//
// The decals (multiply, and the blend and additive layers, which are
// decals as well) are pulled towards the camera a little so that they
// don't fight with the surface underneath, which otherwise shows as
// flicker where the two swap places from one frame to the next.
//
const decal = {polygonOffset: true,
               polygonOffsetFactor: -1,
               polygonOffsetUnits: -4};
const over = {transparent: true, depthWrite: false};

const blending =
{
  blend:    {...over, ...decal},
  cloud:    {...over},
  multiply: {...over, ...decal,
             blending: THREE.CustomBlending,
             blendSrc: THREE.ZeroFactor,
             blendDst: THREE.SrcColorFactor},
  add:      {...over, ...decal,
             blending: THREE.CustomBlending,
             blendSrc: THREE.OneFactor,
             blendDst: THREE.OneFactor}
};

// Return a promise for the image texture at url (the sky), set up the way
// the game samples it.
//
// We run in a worker (see worker.js), where there are no image elements,
// so the images are decoded to bitmaps, which also happens off the thread
// that draws. The bitmaps are decoded exactly as stored: no flip (the
// game's uvs assume D3D's top-left origin, and so do the images), no
// premultiplied alpha (the cutouts test it), and no color conversion
// (the shaders do their own).
//
function load_texture (loader, url)
{
  return new Promise ((resolve, reject) =>
  {
    loader.load (url,
                 (b) =>
                 {
                   const t = new THREE.Texture (b);

                   t.flipY = false;
                   t.colorSpace = THREE.SRGBColorSpace;
                   t.wrapS = t.wrapT = THREE.RepeatWrapping;
                   t.anisotropy = 4;
                   t.needsUpdate = true;

                   // Once the texture is on the GPU, the decoded bitmap is
                   // only taking up memory (several MB for the larger
                   // ones), so we close it. Note that this means the
                   // texture can't be uploaded again, which only a lost
                   // context would call for, and we don't restore those
                   // (see worker.js).
                   //
                   t.onUpdate = () =>
                   {
                     b.close ();
                     t.onUpdate = null;
                   };

                   resolve (t);
                 },
                 undefined,
                 reject);
  });
}

// Return a promise for the Basis transcoder, which we only load once.
//
// Note that we drive it ourselves rather than through three.js's
// KTX2Loader, which runs it in workers of its own made from blob: URLs.
// The page's CSP doesn't allow those, and we are in a worker already.
//
// We can't use the transcoder three.js ships either, whose glue code calls
// new Function(), which the CSP blocks as well. Ours (in basis/, see the
// README there) is built without that. It is a plain script that defines
// BASIS rather than a module, so we have webpack copy it, along with its
// wasm, and load it with importScripts(), which our worker, not being a
// module, has.
//
let transcoder = null;

function basis ()
{
  if (transcoder === null)
  {
    // Note that the transcoder finds its wasm itself, which with
    // locateFile() is where webpack put it, and compiles it as it streams
    // in.
    //
    const wasm = new URL ('./basis/basis_transcoder.wasm', import.meta.url).href;

    importScripts (new URL ('./basis/basis_transcoder.js', import.meta.url).href);
    transcoder = self.BASIS ({locateFile: () => wasm}).then ((m) =>
    {
      m.initializeBasis ();
      return m;
    });
  }

  return transcoder;
}

// The GPU formats a KTX2 file of ours (ETC1S, see convert.py) can be
// transcoded to, best first: the transcoder's format, three.js's, and the
// extension it needs, with alpha and without. BC1 and BC3 come first,
// since desktop GPUs have them and they are the smallest; ETC2 is what
// phones have. The last resort is plain RGBA, which at least is no worse
// than the images we used to ship.
//
// Note that BC1 and BC3 come in sRGB only with an extension of their own,
// which a GPU may lack while having the plain one.
//
const gpu_formats = [
  {ext: 'WEBGL_compressed_texture_s3tc', srgb: 'WEBGL_compressed_texture_s3tc_srgb',
   rgb: [2, THREE.RGB_S3TC_DXT1_Format], rgba: [3, THREE.RGBA_S3TC_DXT5_Format]},
  {ext: 'WEBGL_compressed_texture_etc',
   rgb: [0, THREE.RGB_ETC2_Format], rgba: [1, THREE.RGBA_ETC2_EAC_Format]},
  {ext: 'EXT_texture_compression_bptc',
   rgb: [6, THREE.RGBA_BPTC_Format], rgba: [6, THREE.RGBA_BPTC_Format]},
  {ext: 'WEBGL_compressed_texture_astc',
   rgb: [10, THREE.RGBA_ASTC_4x4_Format], rgba: [10, THREE.RGBA_ASTC_4x4_Format]},
  {rgb: [13, THREE.RGBAFormat], rgba: [13, THREE.RGBAFormat]}];

// Return a promise for the KTX2 texture at url, transcoded for renderer: a
// texture array if array is true (the color maps), otherwise a plain
// texture (the lightmaps). Throw if the file can't be fetched or read.
//
// Note that an array of a single layer comes as a file without layers
// (basisu writes it the same as a plain texture), so we go by what the
// caller wants rather than by the file. A plain texture where the shader
// samples an array draws garbage.
//
async function load_ktx2 (renderer, url, array)
{
  const srgb = array;

  const [m, data] = await Promise.all ([basis (), fetch_as (url, 'arrayBuffer')]);
  const f = new m.KTX2File (new Uint8Array (data));

  try
  {
    if (!f.isValid () || !f.startTranscoding ())
      throw new Error (`unable to read ${url}`);

    const w = f.getWidth ();
    const h = f.getHeight ();
    const layers = array ? Math.max (1, f.getLayers ()) : 1;
    const levels = f.getLevels ();
    const alpha = f.getHasAlpha ();
    const ex = renderer.extensions;
    const fmt = gpu_formats.find ((x) => x.ext === undefined ||
                                         (ex.has (x.ext) &&
                                          (!srgb || x.srgb === undefined || ex.has (x.srgb))));
    const [tf, format] = alpha ? fmt.rgba : fmt.rgb;

    // Transcode every level, with the layers of a level one after the
    // other, which is how a texture array takes them. The plain RGBA last
    // resort only gets the first level and leaves the rest to the GPU,
    // since three.js can't take levels of its own for an uncompressed
    // array.
    //
    const mipmaps = [];

    for (let l = 0; l < (tf === 13 ? 1 : levels); l++)
    {
      const parts = [];
      let lw = 0, lh = 0;

      for (let i = 0; i < layers; i++)
      {
        const info = f.getImageLevelInfo (l, i, 0);
        const dst = new Uint8Array (f.getImageTranscodedSizeInBytes (l, i, 0, tf));

        if (!f.transcodeImage (dst, l, i, 0, tf, 0, -1, -1))
          throw new Error (`unable to transcode ${url}`);

        parts.push (dst);
        lw = info.origWidth;
        lh = info.origHeight;
      }

      const all = new Uint8Array (parts.reduce ((n, x) => n + x.length, 0));
      parts.reduce ((o, x) => (all.set (x, o), o + x.length), 0);
      mipmaps.push ({data: all, width: lw, height: lh});
    }

    let t;

    if (tf === 13)
    {
      t = array
        ? new THREE.DataArrayTexture (mipmaps[0].data, w, h, layers)
        : new THREE.DataTexture (mipmaps[0].data, w, h);
      t.generateMipmaps = true;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.magFilter = THREE.LinearFilter;
    }
    else
    {
      t = array
        ? new THREE.CompressedArrayTexture (mipmaps, w, h, layers, format)
        : new THREE.CompressedTexture (mipmaps, w, h, format);
      t.minFilter = levels > 1 ? THREE.LinearMipmapLinearFilter
                               : THREE.LinearFilter;
    }

    // The color maps are colors and the lightmaps data (see convert.py).
    //
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    t.needsUpdate = true;

    // As with the vertex data, once the texture is on the GPU we have no
    // more use for our copy (see release()).
    //
    t.onUpdate = () =>
    {
      if (t.isCompressedTexture)
        t.mipmaps = [];
      else
        t.image.data = null;

      t.onUpdate = null;
    };

    return t;
  }
  finally
  {
    f.close ();
    f.delete ();
  }
}

// Return the vertex stream r ([offset, length] into bin) of n vertices of
// size bytes each, decoded with filter, as a T array.
//
function stream (bin, r, n, size, filter, T)
{
  const out = new Uint8Array (n * size);
  MeshoptDecoder.decodeVertexBuffer (out, n, size,
                                     new Uint8Array (bin, r[0], r[1]),
                                     filter);
  return new T (out.buffer);
}

// Let go of the array of the attribute whose upload this is called for
// (see BufferAttribute.onUpload()).
//
function release ()
{
  this.array = null;
}

// Return a promise for the response to the request for url, read by
// method (json, arrayBuffer), with the fetch() options init. Throw if the
// request fails.
//
async function fetch_as (url, method, init = {})
{
  const r = await fetch (url, init);

  if (!r.ok)
    throw new Error (`unable to fetch ${url}: HTTP ${r.status}`);

  return r[method] ();
}

// Create the scene drawing into canvas (an OffscreenCanvas) and return
// once everything it needs is loaded. The bundle is fetched relative to
// options.base, which must end with a slash, and options.params overrides
// the grade (see below). Throw if any part of the bundle can't be fetched.
//
// The caller positions the returned camera and calls render() with the
// time in seconds, which only drives the scrolling layers.
//
export async function create_scene (canvas, options = {})
{
  const base = options.base;
  const antialias = options.antialias ?? true;

  // The default grade, tuned by eye on Highrise. shots.json overrides it
  // per map. Note that the grade sits on top of the map's own sun and
  // lightmaps, which we use as they are.
  //
  const params = {
    lmScale: 0.6,
    sunScale: 3.4,
    sunTint: [1.2, 0.92, 0.68],
    exposure: 1.3,
    skyExposure: 1.0,
    skyYaw: 0.0,
    ambient: [0.25, 0.28, 0.34],
    fogColor: [0.11, 0.13, 0.17],
    fogSunColor: [0.85, 0.6, 0.35],
    fogDensity: 0.0014,
    fogHeight: 0.0,
    skyFog: 0.0,
    modelLight: 1.0,
    ...options.params};

  const renderer = new THREE.WebGLRenderer ({
    canvas,
    antialias,
    alpha: false,
    powerPreference: 'high-performance'});

  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = params.exposure;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  // The server lets browsers keep the bundle's files for good, and their
  // names don't change when a bundle is regenerated. So we always check
  // the manifest with the server (which costs a round trip and, while it
  // hasn't changed, no download), and fetch everything else under the id
  // the manifest gives (see convert.py), which changes with the files.
  //
  const manifest = await fetch_as (base + 'scene.json', 'json', {cache: 'no-cache'});

  // A bundle from before convert.py made texture arrays (or one from after
  // the next change to it) is one we can't draw, which the page treats the
  // same as one that fails to load.
  //
  if (manifest.version !== 2)
    throw new Error (`unsupported bundle version ${manifest.version}`);

  const v = `?v=${manifest.id}`;
  const [bin] = await Promise.all ([
    fetch_as (base + 'scene.bin' + v, 'arrayBuffer'),
    MeshoptDecoder.ready]);

  // Fetch every texture up front. The page only fades the scene in once it
  // is complete, so there is nothing to gain from drawing before they are
  // all here.
  //
  const loader = new THREE.ImageBitmapLoader ();

  loader.setOptions ({imageOrientation: 'none',
                      premultiplyAlpha: 'none',
                      colorSpaceConversion: 'none'});

  const lightmaps = [];
  const [arrays, sky_tex] = await Promise.all ([
    Promise.all (manifest.arrays.map ((_, i) => load_ktx2 (renderer, `${base}tex/a${i}.ktx2${v}`, true))),
    load_texture (loader, `${base}tex/sky.webp${v}`),
    ...Array.from ({length: manifest.lightmaps}, async (_, i) =>
    {
      lightmaps[i] = await load_ktx2 (renderer, `${base}tex/lm${i}.ktx2${v}`, false);
    })]);

  // Lightmap uvs stay inside the atlas, and clamping keeps filtering at
  // its edges from picking up the opposite side. The panorama only wraps
  // around horizontally.
  //
  for (const t of lightmaps)
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;

  sky_tex.wrapT = THREE.ClampToEdgeWrapping;

  // Opaque surfaces without a color map (see convert.py) sample this, and
  // surfaces without a lightmap this, which their shaders never read.
  //
  const white = new THREE.DataArrayTexture (new Uint8Array ([255, 255, 255, 255]),
                                            1,
                                            1,
                                            1);
  white.needsUpdate = true;

  const black = new THREE.DataTexture (new Uint8Array ([0, 0, 0, 0]), 1, 1);
  black.needsUpdate = true;

  const tex = [...arrays, ...lightmaps, sky_tex, white, black];

  const scene = new THREE.Scene ();
  const sun_dir = new THREE.Vector3 (...manifest.sun.dir).normalize ();
  const sun_color = new THREE.Color (...manifest.sun.color)
    .multiply (new THREE.Color (...params.sunTint));

  // The uniforms every material shares. Changing one of them (say, while
  // tuning a grade) changes it everywhere.
  //
  const shared = {
    sunDir: {value: sun_dir},
    sunColor: {value: sun_color},
    ambient: {value: new THREE.Color (...params.ambient)},
    lmScale: {value: params.lmScale},
    sunScale: {value: params.sunScale},
    modelLight: {value: params.modelLight},
    fogColor: {value: new THREE.Color (...params.fogColor)},
    fogSunColor: {value: new THREE.Color (...params.fogSunColor)},
    fogDensity: {value: params.fogDensity},
    fogHeight: {value: params.fogHeight}};

  // Positions arrive quantized to 16 bits within the bundle's bounds, and
  // we expand them here. That way three.js sees the real positions and
  // works out bounding spheres, and so culling, the usual way.
  //
  const bmin = manifest.bounds.min;
  const ext = manifest.bounds.max.map ((v, i) => v - bmin[i]);
  const scrolling = [];

  for (const g of manifest.groups)
  {
    const n = g.count;
    const q = stream (bin, g.pos, n, 8, 'NONE', Uint16Array);
    const pos = new Float32Array (n * 3);

    for (let i = 0; i < n; i++)
    {
      pos[i * 3] = bmin[0] + (q[i * 4] / 65535) * ext[0];
      pos[i * 3 + 1] = bmin[1] + (q[i * 4 + 1] / 65535) * ext[1];
      pos[i * 3 + 2] = bmin[2] + (q[i * 4 + 2] / 65535) * ext[2];
    }

    const geo = new THREE.BufferGeometry ();
    geo.setAttribute ('position', new THREE.BufferAttribute (pos, 3));
    const attribute = (a, size, normalized = false) =>
      new THREE.BufferAttribute (a, size, normalized);

    geo.setAttribute ('normal',
                      attribute (stream (bin, g.nrm, n, 4, 'OCTAHEDRAL', Int8Array), 4, true));
    geo.setAttribute ('uv',
                      attribute (stream (bin, g.uv, n, 8, 'EXPONENTIAL', Float32Array), 2));
    geo.setAttribute ('mat',
                      attribute (stream (bin, g.mat, n, 4, 'NONE', Uint8Array), 4, true));

    if (g.lm !== undefined)
      geo.setAttribute ('uv1',
                        attribute (stream (bin, g.lm, n, 4, 'NONE', Uint16Array), 2, true));

    const ic = g.tris * 3;
    const isz = g.idx16 ? 2 : 4;
    const idx = new Uint8Array (ic * isz);

    MeshoptDecoder.decodeIndexBuffer (idx, ic, isz,
                                      new Uint8Array (bin, g.idx[0], g.idx[1]));
    geo.setIndex (new THREE.BufferAttribute (g.idx16
                                             ? new Uint16Array (idx.buffer)
                                             : new Uint32Array (idx.buffer),
                                             1));
    geo.computeBoundingSphere ();

    // The same goes for the vertex data: once uploaded, three.js no longer
    // needs it (the bounding sphere is already computed), so we let go of
    // the arrays, which for a whole map are tens of MB.
    //
    for (const x of [...Object.values (geo.attributes), geo.index])
      x.onUpload (release);

    // Pick the shader variant.
    //
    const defines = {};

    if (g.lmap >= 0)
      defines.LIGHTMAP = '';

    for (const d of variants[g.kind] ?? [])
      defines[d] = '';

    if (g.kind === 'cutout' && !antialias)
      defines.ALPHA_TEST = '';

    const uv_scroll = {value: new THREE.Vector2 ()};

    const mat = new THREE.ShaderMaterial ({
      vertexShader: vert,
      fragmentShader: frag,
      defines,
      uniforms: {
        ...shared,
        map: {value: g.array >= 0 ? arrays[g.array] : white},
        lm: {value: g.lmap >= 0 ? lightmaps[g.lmap] : black},
        opacity: {value: 1},
        uvScroll: uv_scroll},
      side: THREE.DoubleSide,
      alphaToCoverage: g.kind === 'cutout' && antialias,
      ...blending[g.kind]});

    // Nothing in the scene moves, so skip the matrix updates.
    //
    const mesh = new THREE.Mesh (geo, mat);
    mesh.renderOrder = order[g.kind];
    mesh.matrixAutoUpdate = false;
    scene.add (mesh);

    if (g.uvAnim && (g.uvAnim[0] || g.uvAnim[1]))
      scrolling.push ({uv_scroll, rate: g.uvAnim});
  }

  // Draw the sky as a unit sphere centered on the camera. It goes first,
  // lands on the far plane, and writes no depth, so everything else draws
  // over it.
  //
  const sky = new THREE.Mesh (
    new THREE.SphereGeometry (1, 48, 24),
    new THREE.ShaderMaterial ({
      vertexShader: sky_vert,
      fragmentShader: sky_frag,
      uniforms: {
        sky: {value: sky_tex},
        yaw: {value: params.skyYaw},
        exposure: {value: params.skyExposure},
        skyFog: {value: params.skyFog},
        fogColor: shared.fogColor,
        fogSunColor: shared.fogSunColor,
        sunDir: shared.sunDir},
      side: THREE.BackSide,
      depthWrite: false}));

  sky.renderOrder = -1;
  sky.frustumCulled = false;
  scene.add (sky);

  // Note the near plane. The depth buffer's precision at a distance goes
  // with how far out the near plane is, and with it at half a meter,
  // surfaces a few centimeters apart a few hundred meters off (brushes
  // that overlap, trim on a wall) took turns in front, which flickers. Our
  // cameras keep tens of meters from anything (see shots.json), so 4
  // meters costs nothing and makes it eight times finer.
  //
  const camera = new THREE.PerspectiveCamera (50, 1, 4, 20000);

  sky.onBeforeRender = () =>
  {
    sky.position.copy (camera.position);
    sky.updateMatrixWorld ();
  };

  const size = new THREE.Vector2 ();

  // Size the drawing buffer to w by h CSS pixels at a pixel ratio of dpr.
  // The canvas element itself is sized by CSS (see _shell.scss).
  //
  function resize (w, h, dpr)
  {
    renderer.setPixelRatio (dpr);
    renderer.setSize (w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix ();
  }

  // Draw the scene at time t (in seconds): all of it, or with clip only
  // the rows from clip[0] to clip[1], in CSS pixels from the top. The rest
  // of the drawing buffer is left as it is, which the browser shows as
  // black, so they should be rows it can't show anyway.
  //
  function render (t, clip = null)
  {
    for (const s of scrolling)
      s.uv_scroll.value.set (s.rate[0] * t, s.rate[1] * t);

    // Note that three.js takes the scissor box in CSS pixels, from the
    // bottom.
    //
    if (clip !== null)
    {
      const h = renderer.getSize (size).y;
      renderer.setScissor (0, h - clip[1], size.x, clip[1] - clip[0]);
    }

    renderer.setScissorTest (clip !== null);
    renderer.render (scene, camera);

    // Alpha to coverage leaves the cutout alpha in the drawing buffer, and
    // the browser may composite the canvas with it even though we asked for
    // no alpha. Bright pixels (say, foliage in thick fog) then come out as
    // colored speckle. So we reset the alpha to opaque before handing the
    // frame over.
    //
    const gl = renderer.getContext ();
    gl.colorMask (false, false, false, true);
    gl.clearColor (0, 0, 0, 1);
    gl.clear (gl.COLOR_BUFFER_BIT);
    renderer.resetState ();
  }

  // Release the GPU resources. The scene is not usable afterwards.
  //
  function dispose ()
  {
    scene.traverse ((o) =>
    {
      o.geometry?.dispose ();
      o.material?.dispose ();
    });

    for (const t of Object.values (tex))
    {
      t.dispose ();
      // A bitmap that never made it to the GPU still holds its pixels.
      //
      if (t.onUpdate !== null && t.image instanceof ImageBitmap)
        t.image.close ();
    }

    renderer.dispose ();
  }

  return {camera, resize, render, dispose};
}
