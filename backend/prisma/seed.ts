import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();
const categories = ['WEDDING', 'BIRTHDAY', 'ENGAGEMENT', 'ANNIVERSARY', 'CORPORATE'] as const;

async function main() {
  const adminSeedPassword = process.env.SEED_ADMIN_PASSWORD;
  const customerSeedPassword = process.env.SEED_CUSTOMER_PASSWORD;
  if (!adminSeedPassword || adminSeedPassword.length < 12 || !customerSeedPassword || customerSeedPassword.length < 12) {
    throw new Error('Set SEED_ADMIN_PASSWORD and SEED_CUSTOMER_PASSWORD to values with at least 12 characters before seeding.');
  }
  const adminPassword = await bcrypt.hash(adminSeedPassword, 10);
  const customerPassword = await bcrypt.hash(customerSeedPassword, 10);
  await prisma.user.upsert({
    where: { email: 'admin@demo.com' },
    update: { passwordHash: adminPassword },
    create: { email: 'admin@demo.com', name: 'Admin', passwordHash: adminPassword, role: 'ADMIN' },
  });
  const alice = await prisma.user.upsert({
    where: { email: 'alice@demo.com' },
    update: { passwordHash: customerPassword },
    create: { email: 'alice@demo.com', name: 'Alice', passwordHash: customerPassword },
  });
  await prisma.user.upsert({
    where: { email: 'bob@demo.com' },
    update: { passwordHash: customerPassword },
    create: { email: 'bob@demo.com', name: 'Bob', passwordHash: customerPassword },
  });

  const templates = new Map<(typeof categories)[number], string>();
  for (const category of categories) {
    const template = await prisma.invitationTemplate.upsert({
      where: { id: `seed-${category.toLowerCase()}` },
      update: { name: category === 'WEDDING' ? 'WEDDING 3D' : `${category} 3D`, renderer: `${category.toLowerCase()}-3d`, ...(category === 'WEDDING' ? { previewImage: '/images/wedding_3D.png' } : {}) },
      create: { id: `seed-${category.toLowerCase()}`, name: category === 'WEDDING' ? 'WEDDING 3D' : `${category} 3D`, category, renderer: `${category.toLowerCase()}-3d`, ...(category === 'WEDDING' ? { previewImage: '/images/wedding_3D.png' } : {}) },
    });
    templates.set(category, template.id);
  }

  await prisma.invitationTemplate.upsert({
    where: { id: 'seed-wedding-premium' },
    update: {
      name: 'WEDDING PREMIUM',
      category: 'WEDDING',
      renderer: 'wedding-premium-3d',
      description: 'An ivory and gold premium wedding invitation with a live event countdown.',
      previewImage: '/images/WEDDING%20PREMIUM.jpg',
      active: true,
    },
    create: {
      id: 'seed-wedding-premium',
      name: 'WEDDING PREMIUM',
      category: 'WEDDING',
      renderer: 'wedding-premium-3d',
      description: 'An ivory and gold premium wedding invitation with a live event countdown.',
      previewImage: '/images/WEDDING%20PREMIUM.jpg',
      active: true,
    },
  });

  const luxuryKandyanHtml = readFileSync(join(__dirname, '..', '..', 'frontend', 'public', 'wedding_3', 'wedding3.html'), 'utf8');
  await prisma.invitationTemplate.upsert({
    where: { id: 'seed-wedding-luxury-kandyan' },
    update: {
      name: 'Luxury Kandyan Wedding',
      category: 'WEDDING',
      renderer: 'wedding-luxury-kandyan-html',
      description: 'A cinematic Kandyan wedding invitation with a gold crest, full-screen video opening, glass details, and live RSVP.',
      previewImage: '/wedding_3/weddin3_template.jpg',
      config: { templateMode: 'html', htmlCode: luxuryKandyanHtml },
      active: true,
    },
    create: {
      id: 'seed-wedding-luxury-kandyan',
      name: 'Luxury Kandyan Wedding',
      category: 'WEDDING',
      renderer: 'wedding-luxury-kandyan-html',
      description: 'A cinematic Kandyan wedding invitation with a gold crest, full-screen video opening, glass details, and live RSVP.',
      previewImage: '/wedding_3/weddin3_template.jpg',
      config: { templateMode: 'html', htmlCode: luxuryKandyanHtml },
      active: true,
    },
  });

  const westernWeddingHtml = readFileSync(join(__dirname, '..', '..', 'frontend', 'public', 'weeding2', 'index.html'), 'utf8');
  await prisma.invitationTemplate.upsert({
    where: { id: 'seed-wedding-western' },
    update: {
      name: 'Western Wedding',
      category: 'WEDDING',
      renderer: 'wedding-western-html',
      description: 'A refined Western wedding invitation with an opening film, live event details, schedule, gallery, and RSVP.',
      previewImage: '/weeding2/weding2_template.png',
      config: { templateMode: 'html', htmlCode: westernWeddingHtml },
      active: true,
    },
    create: {
      id: 'seed-wedding-western',
      name: 'Western Wedding',
      category: 'WEDDING',
      renderer: 'wedding-western-html',
      description: 'A refined Western wedding invitation with an opening film, live event details, schedule, gallery, and RSVP.',
      previewImage: '/weeding2/weding2_template.png',
      config: { templateMode: 'html', htmlCode: westernWeddingHtml },
      active: true,
    },
  });

  const sakuraVerseHtml = readFileSync(join(__dirname, '..', '..', 'frontend', 'public', 'wedding4', 'wedding4.html'), 'utf8');
  await prisma.invitationTemplate.upsert({
    where: { id: 'seed-wedding-sakura-verse' },
    update: {
      name: 'Sakura Verse',
      category: 'WEDDING',
      renderer: 'wedding-sakura-verse-html',
      description: 'Gentle pastel floral frame for romantic invitations',
      previewImage: '/wedding4/wedding4.jpeg',
      config: { templateMode: 'html', htmlCode: sakuraVerseHtml },
      active: true,
    },
    create: {
      id: 'seed-wedding-sakura-verse',
      name: 'Sakura Verse',
      category: 'WEDDING',
      renderer: 'wedding-sakura-verse-html',
      description: 'Gentle pastel floral frame for romantic invitations',
      previewImage: '/wedding4/wedding4.jpeg',
      config: { templateMode: 'html', htmlCode: sakuraVerseHtml },
      active: true,
    },
  });

  const anniversaryHtml = readFileSync(join(__dirname, 'templates', 'anniversary-ivory-crest-botanical-soiree.html'), 'utf8');
  await prisma.invitationTemplate.upsert({
    where: { id: 'seed-anniversary-ivory-crest-botanical-soiree' },
    update: {
      name: 'Ivory Crest & Botanical Soirée',
      category: 'ANNIVERSARY',
      renderer: 'anniversary-botanical-3d',
      description: 'An ivory, botanical anniversary invitation with a 3D crest, golden particles, a live countdown, and event details.',
      previewImage: '/images/anivasary.png',
      config: { templateMode: 'html', htmlCode: anniversaryHtml },
    },
    create: {
      id: 'seed-anniversary-ivory-crest-botanical-soiree',
      name: 'Ivory Crest & Botanical Soirée',
      category: 'ANNIVERSARY',
      renderer: 'anniversary-botanical-3d',
      description: 'An ivory, botanical anniversary invitation with a 3D crest, golden particles, a live countdown, and event details.',
      previewImage: '/images/anivasary.png',
      config: { templateMode: 'html', htmlCode: anniversaryHtml },
    },
  });

  const velvetAnniversaryHtml = readFileSync(join(__dirname, 'templates', 'anniversary-velvet.html'), 'utf8');
  await prisma.invitationTemplate.upsert({
    where: { id: 'seed-anniversary-velvet' },
    update: {
      name: 'Velvet Anniversary',
      category: 'ANNIVERSARY',
      renderer: 'anniversary-velvet-html',
      description: 'A romantic velvet anniversary invitation with a 3D photo carousel, motion effects, event details, and an interactive invitation card.',
      previewImage: '/images/Velvet%20Anniversary.jpg',
      config: { templateMode: 'html', htmlCode: velvetAnniversaryHtml },
      active: true,
    },
    create: {
      id: 'seed-anniversary-velvet',
      name: 'Velvet Anniversary',
      category: 'ANNIVERSARY',
      renderer: 'anniversary-velvet-html',
      description: 'A romantic velvet anniversary invitation with a 3D photo carousel, motion effects, event details, and an interactive invitation card.',
      previewImage: '/images/Velvet%20Anniversary.jpg',
      config: { templateMode: 'html', htmlCode: velvetAnniversaryHtml },
      active: true,
    },
  });

  const event = await prisma.event.upsert({
    where: { slug: 'alice-wedding' },
    update: {},
    create: {
      slug: 'alice-wedding', title: 'Alice & Sam', date: new Date('2027-03-20T16:00:00Z'),
      venue: 'Grand Hall', published: true, customerId: alice.id,
      templateId: templates.get('WEDDING')!, data: { color: '#b8860b', message: 'Join us!' },
    },
  });
  await prisma.rsvp.upsert({
    where: { id: 'seed-alice-wedding-jo' },
    update: {},
    create: { id: 'seed-alice-wedding-jo', eventId: event.id, guestName: 'Jo', status: 'ATTENDING', guestCount: 2 },
  });
}

main().catch((error: unknown) => {
  console.error('Database seed failed:', error);
  process.exitCode = 1;
}).finally(async () => prisma.$disconnect());
