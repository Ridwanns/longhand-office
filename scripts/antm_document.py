"""Fingerprint the public ASX half-year filing after the PDF reader opens it.

The ASX distributor regenerates its file ID, modification date and transport
wrapper on each download. Compare the actual objects, including every drawing,
font, image and annotation. This profile is specific to the reviewed PDF.
"""
import hashlib
import io
import json
import sys

from pypdf import PdfReader
from pypdf.generic import (ArrayObject, BooleanObject, ByteStringObject, DictionaryObject,
                           IndirectObject, NameObject, NullObject, StreamObject, TextStringObject)


def canonical(obj):
    if isinstance(obj, IndirectObject):
        return ['reference', obj.idnum, obj.generation]
    if isinstance(obj, StreamObject):
        data = obj.get_data()
        if len(data) > 16_000_000:
            raise ValueError('Unexpected stream size')
        return ['stream', hashlib.sha256(data).hexdigest(),
                sorted((str(k), canonical(v)) for k, v in obj.items() if k != '/Length')]
    if isinstance(obj, DictionaryObject):
        return ['dictionary', sorted((str(k), canonical(v)) for k, v in obj.items())]
    if isinstance(obj, ArrayObject):
        return ['array', [canonical(v) for v in obj]]
    if isinstance(obj, ByteStringObject):
        return ['bytes', bytes(obj).hex()]
    if isinstance(obj, TextStringObject):
        return ['text', str(obj)]
    if isinstance(obj, NameObject):
        return ['name', str(obj)]
    if isinstance(obj, NullObject):
        return None
    if isinstance(obj, BooleanObject):
        return bool(obj.value)
    if isinstance(obj, (float, int)):
        return obj
    raise ValueError('Unknown PDF object')


def fingerprint(data):
    if not 3_400_000 <= len(data) <= 3_550_000 or not data.rstrip().endswith(b'%%EOF'):
        raise ValueError('Unexpected ASX file')
    # The reviewed ASX PDF itself contains an inaccurate stream length.
    # Use normal PDF reader recovery and still require the entire object digest.
    document = PdfReader(io.BytesIO(data), strict=False)
    if (set(document.trailer) != {'/Size', '/Info', '/Root', '/Encrypt', '/ID'}
            or document.trailer['/Size'] != 3489 or set(document.xref) != {0, 65535}
            or set(document.xref[0]) != set(range(1, 3489)) or document.xref_objStm
            or len(document.pages) != 184):
        raise ValueError('Unexpected ASX document structure')
    for key, expected in [('/Root', 555), ('/Info', 1), ('/Encrypt', 3488)]:
        if canonical(document.trailer.raw_get(key)) != ['reference', expected, 0]:
            raise ValueError('Unexpected trailer reference')
    info = document.trailer['/Info']
    if set(info) != {'/Producer', '/ModDate'}:
        raise ValueError('Unexpected metadata')
    digest = hashlib.sha256(b'ASX-ANTM-2026-H1-v1\n')
    for number in range(1, 3488):
        obj = document.get_object(IndirectObject(number, 0, document))
        content = canonical(info['/Producer']) if number == 1 else canonical(obj)
        digest.update(json.dumps([number, content], separators=(',', ':'), allow_nan=False).encode())
        digest.update(b'\n')
    return digest.hexdigest()


if __name__ == '__main__':
    print(fingerprint(sys.stdin.buffer.read(3_550_001)))
