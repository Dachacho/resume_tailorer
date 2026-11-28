import { describe, expect, it } from 'vitest';
import { readLatexSource } from './file-parser.js';
import { MAX_LATEX_CHARACTERS } from '../lib/constants.js';

const valid = `\\documentclass{article}
\\begin{document}
Alex Rivera --- Product Designer with eight years of experience.
\\end{document}`;

function texFile(content: string | Buffer, name = 'resume.tex') {
  return {
    buffer: Buffer.isBuffer(content) ? content : Buffer.from(content),
    mimetype: 'application/x-tex',
    originalname: name,
  };
}

describe('latex parser', () => {
  it('reads a valid LaTeX document and normalizes newlines/BOM', async () => {
    const source = await readLatexSource(
      texFile(`\uFEFF${valid.replace(/\n/g, '\r\n')}`)
    );

    expect(source).toBe(valid);
  });

  it('rejects an empty file', async () => {
    await expect(readLatexSource(texFile(''))).rejects.toMatchObject({
      status: 400,
      message: expect.stringContaining('empty'),
    });
  });

  it('rejects binary data such as a PDF', async () => {
    await expect(
      readLatexSource(texFile(Buffer.from([0x25, 0x50, 0x00, 0x44])))
    ).rejects.toMatchObject({
      status: 400,
      message: expect.stringContaining('binary data'),
    });
  });

  it('rejects invalid UTF-8', async () => {
    await expect(
      readLatexSource(texFile(Buffer.from([0xff, 0xfe, 0x00, 0x01])))
    ).rejects.toMatchObject({ status: 400 });
  });

  it('rejects a LaTeX fragment without documentclass or end', async () => {
    await expect(
      readLatexSource(
        texFile('\\begin{document}\nJust some text that is long enough here.\n')
      )
    ).rejects.toMatchObject({
      status: 400,
      message: expect.stringContaining('complete LaTeX resume'),
    });
  });

  it('rejects a file that is too short', async () => {
    await expect(
      readLatexSource(texFile('\\documentclass{article}'))
    ).rejects.toMatchObject({
      status: 400,
      message: expect.stringContaining('too short'),
    });
  });

  it('rejects a document over the character limit', async () => {
    const huge = `${valid}\n${'x'.repeat(MAX_LATEX_CHARACTERS)}`;

    await expect(readLatexSource(texFile(huge))).rejects.toMatchObject({
      status: 400,
      message: expect.stringContaining('too long'),
    });
  });
});
