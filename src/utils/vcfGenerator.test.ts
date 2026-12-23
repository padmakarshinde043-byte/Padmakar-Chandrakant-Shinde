import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeVcfPhone10,
  extractFirstAndLastName,
  formatVcfContactDisplayName,
  buildVcfContactsPool,
  generateVcfContent,
  buildVcfFilename,
} from './vcfGenerator';
import type { Leader } from '../data/mahasanghData';
import type { OfficialMember } from '../data/rkMaharashtraData';

test('normalizeVcfPhone10 converts Marathi digits, strips +91/0, and rejects placeholders', () => {
  assert.deepEqual(normalizeVcfPhone10('९८६०७०४०९८'), {
    mobile10: '9860704098',
    e164Phone: '+919860704098',
  });
  assert.deepEqual(normalizeVcfPhone10('+91 94218 21465'), {
    mobile10: '9421821465',
    e164Phone: '+919421821465',
  });
  assert.deepEqual(normalizeVcfPhone10('09890307699'), {
    mobile10: '9890307699',
    e164Phone: '+919890307699',
  });
  assert.equal(normalizeVcfPhone10('9800000001'), null);
  assert.equal(normalizeVcfPhone10('-'), null);
  assert.equal(normalizeVcfPhone10('9999999999'), null);
});

test('extractFirstAndLastName strips salutations and outputs first + last name by default', () => {
  const fromLeader = extractFirstAndLastName('श्री. नाना शंकर गाढवे');
  assert.equal(fromLeader.shortName, 'नाना गाढवे');

  const withMiddle = extractFirstAndLastName('श्री. नाना शंकर गाढवे', null, null, null, true);
  assert.equal(withMiddle.shortName, 'नाना शंकर गाढवे');

  const fromLeaderNoSpace = extractFirstAndLastName('श्री.महेश बबन लबडे');
  assert.equal(fromLeaderNoSpace.shortName, 'महेश लबडे');

  const nameStartingWithShri = extractFirstAndLastName('श्री श्रीकांत माधवराव गौंड');
  assert.equal(nameStartingWithShri.shortName, 'श्रीकांत गौंड');

  const fromOfficial = extractFirstAndLastName(
    'श्री. राजेंद्र शिवाजी खैरनार',
    'राजेंद्र',
    'शिवाजी',
    'खैरनार',
    false
  );
  assert.equal(fromOfficial.shortName, 'राजेंद्र खैरनार');
});

test('formatVcfContactDisplayName formats exactly as Role, District FirstName LastName', () => {
  assert.equal(
    formatVcfContactDisplayName({
      roleTitle: 'जिल्हा अध्यक्ष',
      locationLabel: 'नाशिक',
      shortName: 'राजेंद्र खैरनार',
    }),
    'जिल्हाध्यक्ष, नाशिक राजेंद्र खैरनार'
  );
  assert.equal(
    formatVcfContactDisplayName({
      roleTitle: 'कोषाध्यक्ष',
      locationLabel: 'ठाणे',
      shortName: 'रमेश कदम',
    }),
    'कोषाध्यक्ष, ठाणे रमेश कदम'
  );
});

test('buildVcfContactsPool supports single/multi categories, deduplicates by mobile, and tracks missing numbers', () => {
  const leaders: Leader[] = [
    {
      id: 'l1',
      name: 'श्री. नाना शंकर गाढवे',
      role: 'जिल्हा अध्यक्ष',
      region: 'अहिल्यानगर',
      education: '',
      phone: '9421821465',
      category: 'जिल्हा अध्यक्ष',
    },
    {
      id: 'l2',
      name: 'श्री अनंत नारायण सानप',
      role: 'जिल्हा अध्यक्ष',
      region: 'बीड',
      education: '',
      phone: '-',
      category: 'जिल्हा अध्यक्ष',
    },
    {
      id: 'l3',
      name: 'श्री. संजय बबनराव देशमुख',
      role: 'राज्य कार्याध्यक्ष',
      region: 'छत्रपती संभाजीनगर — मराठवाडा विभाग',
      education: '',
      phone: '9822001122',
      category: 'राज्य कार्यकारिणी',
    },
    {
      id: 'l4',
      name: 'श्रीमती सुनिता अनंत कुलकर्णी',
      role: 'महिला आघाडी राज्य अध्यक्ष',
      region: 'पुणे',
      education: '',
      phone: '9765001122',
      category: 'महिला आघाडी राज्य कार्यकारिणी',
    },
  ];

  const officials: OfficialMember[] = [
    {
      id: 'o1',
      salutation: 'श्री.',
      firstName: 'नाना',
      middleName: 'शंकर',
      lastName: 'गाढवे',
      appointedPost: 'जिल्हाध्यक्ष',
      district: 'अहिल्यानगर',
      currentCadre: 'केंद्रप्रमुख',
      workingPlace: 'केंद्र अ',
      mobile: '9421821465', // duplicate of leader l1
      updatedAt: '',
    },
    {
      id: 'o2',
      salutation: 'श्री.',
      firstName: 'रमेश',
      middleName: 'हरी',
      lastName: 'कदम',
      appointedPost: 'कोषाध्यक्ष',
      district: 'ठाणे',
      currentCadre: 'केंद्रप्रमुख',
      workingPlace: 'केंद्र ब',
      mobile: '9811223344',
      updatedAt: '',
    },
    {
      id: 'o3',
      salutation: 'श्री.',
      firstName: 'विकास',
      middleName: 'दत्तात्रय',
      lastName: 'पवार',
      appointedPost: 'कार्याध्यक्ष',
      district: 'नाशिक',
      currentCadre: 'केंद्रप्रमुख',
      workingPlace: 'केंद्र क',
      mobile: '9850112233',
      updatedAt: '',
    },
  ];

  // Single category: जिल्हाध्यक्ष only
  const presidentsOnly = buildVcfContactsPool({
    dynamicLeaders: leaders,
    officials,
    selectedCategories: ['district_presidents'],
  });
  assert.equal(presidentsOnly.contacts.length, 1);
  assert.equal(presidentsOnly.contacts[0].formattedContactName, 'जिल्हाध्यक्ष, अहिल्यानगर नाना गाढवे');
  assert.equal(presidentsOnly.missingContacts.length, 1);
  assert.equal(presidentsOnly.missingContacts[0].locationLabel, 'बीड');

  // Combined multi-category selection
  const combined = buildVcfContactsPool({
    dynamicLeaders: leaders,
    officials,
    selectedCategories: [
      'district_presidents',
      'state_karyadhyaksha',
      'district_karyadhyaksha',
      'women_wing',
      'treasurers',
    ],
  });
  assert.equal(combined.contacts.length, 5);
  assert.ok(combined.contacts.some((c) => c.formattedContactName === 'कोषाध्यक्ष, ठाणे रमेश कदम'));
  assert.ok(combined.contacts.some((c) => c.formattedContactName === 'कार्याध्यक्ष, नाशिक विकास पवार'));
  assert.ok(
    combined.contacts.some(
      (c) => c.formattedContactName === 'राज्य कार्याध्यक्ष, छत्रपती संभाजीनगर संजय देशमुख'
    )
  );
  assert.ok(
    combined.contacts.some((c) => c.formattedContactName === 'महिला आघाडी राज्य अध्यक्ष, पुणे सुनिता कुलकर्णी')
  );
});

test('generateVcfContent creates valid UTF-8 vCard 3.0 entries and buildVcfFilename names appropriately', () => {
  const pool = buildVcfContactsPool({
    dynamicLeaders: [
      {
        id: 'l1',
        name: 'श्री. संतोष विलास पाटील',
        role: 'जिल्हा सरचिटणीस',
        region: 'पुणे',
        education: '',
        phone: '9823009988',
        category: 'जिल्हा सरचिटणीस',
      },
    ],
    officials: [],
    selectedCategories: ['district_secretaries'],
  });

  const vcf = generateVcfContent(pool.contacts);
  assert.ok(vcf.startsWith('BEGIN:VCARD\r\nVERSION:3.0\r\n'));
  assert.match(vcf, /FN:जिल्हा सरचिटणीस, पुणे संतोष पाटील/);
  assert.match(vcf, /N:;जिल्हा सरचिटणीस, पुणे संतोष पाटील;;;/);
  assert.match(vcf, /TEL;TYPE=CELL:\+919823009988/);
  assert.ok(vcf.trim().endsWith('END:VCARD'));

  const singleFile = buildVcfFilename(['district_presidents']);
  assert.match(singleFile, /^सर्व_जिल्हाध्यक्ष_\d{4}-\d{2}-\d{2}\.vcf$/);

  const multiFile = buildVcfFilename(['district_presidents', 'treasurers'], 'नाशिक');
  assert.match(multiFile, /^नाशिक_महासंघ_निवडक_पदाधिकारी_2_गट_\d{4}-\d{2}-\d{2}\.vcf$/);
});
