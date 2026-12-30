/**
 * The smallest 3D model of a site: a field with two pitches, as a GLB file.
 * Every surface is the same square, scaled to its size.
 */
export function siteGlb(): Buffer {
  const positions = new Float32Array([
    -0.5, 0, -0.5, -0.5, 0, 0.5, 0.5, 0, 0.5, 0.5, 0, -0.5
  ]);
  const indices = new Uint16Array([0, 1, 2, 0, 2, 3]);
  const data = Buffer.concat([
    Buffer.from(positions.buffer),
    Buffer.from(indices.buffer)
  ]);
  const pitch = (x: number, ground: number) => ({
    name: 'pitch',
    translation: [x, 0.1, 0],
    children: [ground]
  });
  const ground = { name: 'ground', mesh: 1, scale: [20, 1, 20] };
  const color = (baseColorFactor: number[]) => ({
    pbrMetallicRoughness: { baseColorFactor }
  });
  const surface = (material: number) => ({
    primitives: [{ attributes: { POSITION: 0 }, indices: 1, material }]
  });
  const gltf = {
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0, 1, 2] }],
    nodes: [
      {
        name: 'site',
        mesh: 0,
        scale: [100, 1, 60],
        extras: { plan: { x0: -50, x1: 50, z0: -30, z1: 30 } }
      },
      pitch(-25, 3),
      pitch(25, 4),
      ground,
      ground
    ],
    meshes: [surface(0), surface(1)],
    materials: [color([0.5, 0.8, 0.3, 1]), color([0.2, 0.5, 0.2, 1])],
    accessors: [
      {
        bufferView: 0,
        componentType: 5126,
        count: 4,
        type: 'VEC3',
        min: [-0.5, 0, -0.5],
        max: [0.5, 0, 0.5]
      },
      { bufferView: 1, componentType: 5123, count: 6, type: 'SCALAR' }
    ],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: positions.byteLength },
      {
        buffer: 0,
        byteOffset: positions.byteLength,
        byteLength: indices.byteLength
      }
    ],
    buffers: [{ byteLength: data.length }]
  };

  /** Chunks are padded to four bytes: JSON with spaces, data with zeros. */
  const chunk = (type: string, content: Buffer, padding: number) => {
    const rest = (4 - (content.length % 4)) % 4;
    const body = Buffer.concat([content, Buffer.alloc(rest, padding)]);
    const head = Buffer.alloc(8);
    head.writeUInt32LE(body.length, 0);
    head.write(type, 4, 'latin1');
    return Buffer.concat([head, body]);
  };
  const chunks = Buffer.concat([
    chunk('JSON', Buffer.from(JSON.stringify(gltf)), 0x20),
    chunk('BIN\0', data, 0)
  ]);
  const header = Buffer.alloc(12);
  header.write('glTF', 0, 'latin1');
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(header.length + chunks.length, 8);
  return Buffer.concat([header, chunks]);
}
