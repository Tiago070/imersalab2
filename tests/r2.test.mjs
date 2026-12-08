import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assinar } from '../src/shared/r2.js';

// Exemplo "GET Object" da documentação da AWS (Signature Version 4, cabeçalho Authorization).
test('assinatura SigV4 confere com o exemplo oficial da AWS', async () => {
  const h = await assinar({
    metodo: 'GET',
    url: 'https://examplebucket.s3.amazonaws.com/test.txt',
    cabecalhos: { range: 'bytes=0-9' },
    hashCorpo: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    chaveId: 'AKIAIOSFODNN7EXAMPLE',
    segredo: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
    regiao: 'us-east-1',
    data: new Date('2013-05-24T00:00:00Z'),
  });
  assert.equal(
    h.authorization,
    'AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE/20130524/us-east-1/s3/aws4_request, SignedHeaders=host;range;x-amz-content-sha256;x-amz-date, Signature=f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41',
  );
});
