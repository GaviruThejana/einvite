import { useEffect, useMemo, useRef, useState } from 'react';
import { getInvitationSample } from '../utils/invitationSamples';
import { formatAgenda } from '../utils/agenda';
import luxuryKandyanHtml from '../../public/wedding_3/wedding3.html?raw';

type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };
export type TemplateConfig = Record<string, JsonValue>;

export function resolveTemplateHtmlSource(template: unknown): string {
  const visited = new Set<object>();
  const visit = (value: unknown, depth = 0): string => {
    if (depth > 5 || value === null || value === undefined) return '';
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (/^\s*</.test(trimmed)) return trimmed;
      if (/^(?:\{|\[)/.test(trimmed)) {
        try { return visit(JSON.parse(trimmed), depth + 1); } catch { return ''; }
      }
      return '';
    }
    if (typeof value !== 'object' || Array.isArray(value) || visited.has(value)) return '';
    visited.add(value);
    const object = value as Record<string, unknown>;
    const mode = String(object.templateMode ?? object.renderMode ?? object.mode ?? object.format ?? '').trim().toLowerCase();
    if (mode === 'json') return '';
    for (const key of ['htmlCode', 'html_code', 'html', 'htmlTemplate', 'html_template', 'templateHtml', 'template_html', 'markup', 'sourceHtml']) {
      const source = object[key];
      if (typeof source === 'string' && source.trim()) return source.trim();
      if (source && typeof source === 'object') {
        const nestedSource = visit(source, depth + 1);
        if (nestedSource) return nestedSource;
      }
    }
    for (const key of ['config', 'templateConfig', 'template_config', 'schema', 'configJson', 'config_json', 'design', 'template', 'content', 'document', 'source', 'code']) {
      const nestedSource = visit(object[key], depth + 1);
      if (nestedSource) return nestedSource;
    }
    return '';
  };
  const source = visit(template);
  const templateId = template && typeof template === 'object' && !Array.isArray(template)
    ? String((template as Record<string, unknown>).id || '')
    : '';
  // Repair stale deployed seed records that still contain the Western template
  // markup. The canonical Kandyan source is already shipped with the frontend.
  if (templateId === 'seed-wedding-luxury-kandyan' && (!source || /\/weeding2\//i.test(source))) {
    return luxuryKandyanHtml;
  }
  return source;
}

export function parseTemplateConfig(raw: string): { config: TemplateConfig | null; error: string } {
  try {
    const value: unknown = JSON.parse(raw || '{}');
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Configuration must be a JSON object.');
    return { config: value as TemplateConfig, error: '' };
  } catch (error) {
    return { config: null, error: error instanceof Error ? error.message : 'Invalid JSON.' };
  }
}

export function createTemplateConfig(category: string): TemplateConfig {
  const label = category.toLowerCase();
  return {
    event_type: category,
    category,
    theme: { name: `${category} celebration`, style: 'editorial', background: '#f7f4ee', accent: '#68734a', text: '#33352c' },
    style: { mood: 'elegant', border: '#d8c89b', radius: 18 },
    dimensions: { width: 760, height: 980 },
    components: {
      cover: { material: 'handmade paper', color: '#f7f4ee', embellishments: ['Fine gold border'], text: [`A celebration with loved ones`, `${category} gathering`] },
      interior: { pop_up_structure: 'Layered invitation', elements: ['A warm welcome'], figures: [], text_blocks: ['We look forward to celebrating together.'], lighting: 'soft', colors: { background: '#fbfaf6', accent: '#68734a' } },
      envelope: { material: 'textured card', color: '#68734a', text: 'With love' },
      RSVP_card: { color: '#f2eddf', text: 'Kindly reply' },
    },
    _editorDefaults: label,
  };
}

export type TemplateEventPreview = {
  slug?: string;
  templateId?: string;
  templateName?: string;
  templateRenderer?: string;
  category?: string;
  title?: string;
  groomName?: string;
  brideName?: string;
  coupleNames?: string;
  hostName?: string;
  eventName?: string;
  date?: string;
  venue?: string;
  message?: string;
  dress?: string;
  mapUrl?: string;
  agenda?: unknown;
  age?: string;
  years?: string;
  imageUrl?: string;
  videoUrl?: string;
  arrivalTime?: string;
  ceremonyTime?: string;
  ceremonyVenue?: string;
  venueNotes?: string;
  accommodation?: string;
  stayDetails?: string;
  rsvpDate?: string;
  gallery?: string[];
  familyLine?: string;
  heroTagline?: string;
  heroHeading?: string;
  heroDescription?: string;
  groomProfession?: string;
  groomBadge?: string;
  groomFullName?: string;
  groomParents?: string;
  groomBio?: string;
  brideProfession?: string;
  brideBadge?: string;
  brideFullName?: string;
  brideParents?: string;
  brideBio?: string;
  storyScene1Badge?: string;
  storyScene1Title?: string;
  storyScene1Description?: string;
  storyScene2Badge?: string;
  storyScene2Title?: string;
  storyScene2Description?: string;
  storyScene3Badge?: string;
  storyScene3Title?: string;
  storyScene3Description?: string;
  saveTheDateLabel?: string;
  ceremonyTitle?: string;
  ceremonyDate?: string;
  ceremonyVenueName?: string;
  ceremonyMapUrl?: string;
  receptionTitle?: string;
  receptionDate?: string;
  receptionTime?: string;
  receptionVenue?: string;
  receptionMapUrl?: string;
  rsvpClosingNote?: string;
};

const escapeHtml = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const fallbackInvitationArt = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800"><defs><linearGradient id="paper" x2="1" y2="1"><stop stop-color="#354b3d"/><stop offset="1" stop-color="#161a17"/></linearGradient><radialGradient id="glow"><stop stop-color="#d9bc7b" stop-opacity=".38"/><stop offset="1" stop-color="#d9bc7b" stop-opacity="0"/></radialGradient></defs><rect width="1200" height="800" fill="url(#paper)"/><circle cx="600" cy="330" r="390" fill="url(#glow)"/><rect x="34" y="34" width="1132" height="732" rx="16" fill="none" stroke="#d9bc7b" stroke-opacity=".7" stroke-width="3"/><path d="M600 180c-72 82-72 160 0 238 72-78 72-156 0-238Zm-8 232h16v130h-16z" fill="#e6d1a1" fill-opacity=".82"/></svg>')}`;
const safeTemplateUrl = (value: string) => {
  const trimmed = value.trim();
  if (/^(https?:|data:image\/|blob:)/i.test(trimmed) || trimmed.startsWith('/')) return trimmed;
  return '';
};

export function buildHtmlTemplateDocument(htmlCode: string, event: TemplateEventPreview = {}, rsvpHref = '#einvite-rsvp', revision = 'preview') {
  const sample = getInvitationSample(event.category);
  const supplied = <K extends keyof TemplateEventPreview>(key: K, fallback: string) => event[key] === undefined ? fallback : String(event[key] || '');
  const dateInput = supplied('date', sample.date);
  const eventDate = dateInput ? new Date(dateInput) : null;
  const validDate = eventDate && Number.isFinite(eventDate.getTime()) ? eventDate : null;
  const dateValue = validDate ? validDate.toLocaleDateString(undefined, { dateStyle: 'long' }) : dateInput;
  const timeValue = validDate ? validDate.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : '';
  const dateTime = validDate ? validDate.toLocaleString(undefined, { dateStyle: 'long', timeStyle: 'short' }) : dateInput;
  const title = event.title !== undefined ? event.title : [event.groomName, event.brideName].filter(Boolean).join(' & ') || supplied('eventName', sample.title);
  const groomName = supplied('groomName', sample.title.split(' & ')[0] || '');
  const brideName = supplied('brideName', sample.title.split(' & ')[1] || '');
  const coupleNames = event.coupleNames !== undefined ? event.coupleNames : [groomName, brideName].filter(Boolean).join(' & ') || title;
  const imageUrl = safeTemplateUrl(event.imageUrl === undefined ? '' : event.imageUrl || '') || (event.imageUrl === undefined ? fallbackInvitationArt : '');
  const videoUrl = safeTemplateUrl(event.videoUrl || '');
  const timeline = formatAgenda(event.agenda === undefined ? sample.agenda : event.agenda);
  const customTextValues = Object.fromEntries(Object.entries(event)
    .filter((entry): entry is [string, string | number] => typeof entry[1] === 'string' || typeof entry[1] === 'number')
    .flatMap(([key, value]) => {
      const stringValue = String(value);
      const snakeKey = key.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`);
      return [[key, stringValue], [snakeKey, stringValue]];
    }));
  const values: Record<string, string> = {
    ...customTextValues,
    title,
    slug: event.slug || '',
    groom_name: groomName,
    bride_name: brideName,
    couple_names: coupleNames,
    host_name: supplied('hostName', ''),
    event_name: supplied('eventName', sample.title),
    date_time: dateTime,
    date: dateValue,
    time: timeValue,
    venue: supplied('venue', sample.venue),
    dress_code: supplied('dress', sample.dress),
    dress: supplied('dress', sample.dress),
    timeline,
    agenda: timeline,
    map_url: safeTemplateUrl(supplied('mapUrl', sample.mapUrl)),
    message: supplied('message', sample.message),
    age: supplied('age', sample.age),
    years: supplied('years', sample.years),
    image_url: imageUrl,
    cover_image: imageUrl,
    video_url: videoUrl,
    arrival_time: supplied('arrivalTime', ''),
    ceremony_time: supplied('ceremonyTime', ''),
    ceremony_venue: supplied('ceremonyVenue', ''),
    venue_notes: supplied('venueNotes', ''),
    accommodation: supplied('accommodation', ''),
    stay_details: supplied('stayDetails', ''),
    rsvp_date: supplied('rsvpDate', ''),
    date_iso: dateInput,
    groom_initial: Array.from(groomName.trim())[0] || '',
    bride_initial: Array.from(brideName.trim())[0] || '',
  };
  const galleryUrls = (event.gallery || []).slice(0, 8).map(safeTemplateUrl).filter(Boolean);
  const gallery = galleryUrls.map((url, index) => {
    const safeUrl = safeTemplateUrl(url);
    return safeUrl ? `<img src="${escapeHtml(safeUrl)}" alt="Invitation gallery photo ${index + 1}" class="einvite-html-gallery-image">` : '';
  }).join('');
  values.gallery = gallery ? `<div class="einvite-html-gallery">${gallery}</div>` : '';
  values.gallery_images = values.gallery;

  let document = htmlCode.trim();
  if (!document) document = '<main><h1>{{title}}</h1><p>{{date_time}}</p><p>{{venue}}</p></main>';
  if (!/<html\b/i.test(document)) document = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body>${document}</body></html>`;
  const headSecurity = '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\' https://cdnjs.cloudflare.com; style-src \'unsafe-inline\' https://cdnjs.cloudflare.com https://fonts.googleapis.com; font-src data: https://fonts.gstatic.com https://cdnjs.cloudflare.com; img-src data: blob: http: https:; media-src data: blob: http: https:; connect-src \'none\'; form-action \'none\'; frame-src \'none\'; object-src \'none\'; base-uri \'self\'">';
  if (/<head\b[^>]*>/i.test(document)) document = document.replace(/<head\b[^>]*>/i, match => `${match}<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">${headSecurity}`);
  else document = document.replace(/<html\b[^>]*>/i, match => `${match}<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">${headSecurity}</head>`);

  // Leave executable/style source intact while replacing invitation tokens in markup.
  const protectedBlocks: string[] = [];
  document = document.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, block => {
    const marker = `__EINVITE_PROTECTED_${protectedBlocks.length}__`;
    protectedBlocks.push(block);
    return marker;
  });
  const normalizeKey = (key: string) => key.trim().toLowerCase().replace(/[\s-]+/g, '_');
  const aliases: Record<string, string> = {
    groomname: 'groom_name', bridename: 'bride_name', couple: 'couple_names', couple_name: 'couple_names', hostname: 'host_name',
    eventname: 'event_name', datetime: 'date_time', dateandtime: 'date_time', dress: 'dress_code', dresscode: 'dress_code',
    mapurl: 'map_url', imageurl: 'image_url', coverimage: 'cover_image', videourl: 'video_url', galleryimages: 'gallery_images',
  };
  document = document.replace(/\{\{\s*([a-z0-9 _-]+)\s*\}\}/gi, (token, rawKey: string, offset: number, source: string) => {
    const normalized = normalizeKey(rawKey);
    const key = aliases[normalized.replace(/_/g, '')] || aliases[normalized] || normalized;
    if (key === 'rsvp_button' || key === 'rsvp_form') return '__EINVITE_RSVP_BUTTON__';
    if (!Object.prototype.hasOwnProperty.call(values, key)) return token;
    const value = values[key];
    if (key === 'gallery' || key === 'gallery_images') return `<div data-einvite-token="gallery" class="einvite-html-gallery">${value}</div>`;
    if (/=\s*[\"'][^\"']*$/.test(source.slice(0, offset))) return `__EINVITE_BIND_${key}__`;
    return `<span data-einvite-token="${escapeHtml(key)}">${escapeHtml(value)}</span>`;
  });
  // Unsupported or misspelled placeholders should not leak into the finished invitation.
  document = document.replace(/\{\{\s*[a-z0-9 _-]+\s*\}\}/gi, '');
  document = document.replace(/__EINVITE_PROTECTED_(\d+)__/g, (_marker, index: string) => protectedBlocks[Number(index)] || '');
  const safeRsvpHref = safeTemplateUrl(rsvpHref) || '#einvite-rsvp';
  const rsvpButton = `<a class="einvite-html-rsvp" href="${escapeHtml(safeRsvpHref)}">Confirm attendance</a>`;
  document = document.replace(/__EINVITE_RSVP_BUTTON__/g, rsvpButton).replace(/\{\{\s*rsvp_button\s*\}\}/gi, rsvpButton).replace(/\{\{\s*rsvp_form\s*\}\}/gi, rsvpButton);

  const bindingData = {
    ...event,
    slug: values.slug,
    ...values,
    gallery: galleryUrls,
    groomName: values.groom_name,
    brideName: values.bride_name,
    eventName: values.event_name,
    hostName: values.host_name,
    dateTime: values.date_time,
    dressCode: values.dress_code,
    mapUrl: values.map_url,
    imageUrl: values.image_url,
    videoUrl: values.video_url,
    arrivalTime: values.arrival_time,
    ceremonyTime: values.ceremony_time,
    ceremonyVenue: values.ceremony_venue,
    ceremonyMapUrl: event.ceremonyMapUrl || '',
    venueNotes: values.venue_notes,
    accommodation: values.accommodation,
    stayDetails: values.stay_details,
    receptionMapUrl: event.receptionMapUrl || '',
    rsvpDate: values.rsvp_date,
  };
  const safeJson = JSON.stringify(bindingData).replace(/</g, '\\u003c');
  const bindingScript = `<style>.einvite-html-rsvp{display:inline-flex;align-items:center;justify-content:center;margin-top:30px;padding:15px 34px;border-radius:999px;background:#2b1f17;color:#ecd9a6;text-decoration:none;letter-spacing:.18em;text-transform:uppercase;font-size:12px}.einvite-html-rsvp:focus-visible{outline:2px solid #b8925a;outline-offset:3px}.einvite-html-gallery{display:grid;grid-template-columns:repeat(auto-fit,minmax(90px,1fr));gap:10px}.einvite-html-gallery-image{width:100%;aspect-ratio:1;object-fit:cover;border-radius:8px}</style><script>(function(){var data=${safeJson};var revision=${JSON.stringify(revision)};if(window.parent===window)document.documentElement.style.setProperty('--einvite-viewport-height',Math.max(320,window.innerHeight)+'px');function url(v){return typeof v==='string'&&(/^(https?:|data:image\\/|blob:)/i.test(v)||v.charAt(0)==='/')?v:''}function keyOf(v){return String(v||'').trim().replace(/^data-/,'').replace(/[A-Z]/g,function(c){return '_'+c.toLowerCase()}).replace(/[\\s-]+/g,'_').toLowerCase()}function aliases(key){var map={groomname:'groom_name',bridename:'bride_name',couple:'couple_names',couple_name:'couple_names',eventname:'event_name',hostname:'host_name',datetime:'date_time',dateandtime:'date_time',dress:'dress_code',dresscode:'dress_code',mapurl:'map_url',imageurl:'image_url',coverimage:'cover_image',videourl:'video_url',galleryimages:'gallery',gallery_images:'gallery'};return map[keyOf(key)]||keyOf(key)}function valueOf(key){key=aliases(key);if(key==='gallery')return data.gallery||[];var camel=key.replace(/_([a-z])/g,function(_,letter){return letter.toUpperCase()});var raw=key==='date_iso'?(data.date_iso||data.date):(data[key]===undefined?data[camel]:data[key]);if((key==='date'||key==='date_time'||key==='time'||key==='rsvp_date')&&raw){var date=new Date(raw);if(Number.isFinite(date.getTime()))return key==='date'||key==='rsvp_date'?date.toLocaleDateString(undefined,{dateStyle:'long'}):key==='time'?date.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'}):date.toLocaleString(undefined,{dateStyle:'long',timeStyle:'short'})}return raw}function bindNode(node,key){key=aliases(key);var value=valueOf(key);if(value===undefined)return;if(key==='gallery'){node.replaceChildren();(data.gallery||[]).forEach(function(src,index){var image=url(src);if(!image)return;var item=document.createElement('img');item.src=image;item.alt='Invitation gallery photo '+(index+1);item.className='einvite-html-gallery-image';node.appendChild(item)});return}if(node.tagName==='VIDEO'){var video=url(value);if(video){node.src=video;if(data.image_url)node.poster=data.image_url;node.load()}else{node.removeAttribute('src');node.pause()}return}if(node.tagName==='IMG'||/image|cover/.test(key)){var image=url(value);if(node.tagName==='IMG'){if(image||data.image_url){node.setAttribute('src',image||data.image_url);node.hidden=false}else{node.removeAttribute('src');node.hidden=true}}else if(image)node.style.backgroundImage='url("'+image.replace(/['"\\\\]/g,'')+'")';return}if(node.tagName==='A'&&(/map|url|link/.test(key))){var link=url(value);if(link){node.setAttribute('href',link);node.hidden=false}else{node.removeAttribute('href');node.hidden=true}return}if(node.tagName==='INPUT'||node.tagName==='TEXTAREA'){node.value=value;return}node.textContent=Array.isArray(value)?value.join(' · '):String(value||'')}var countdownTimer;function updateCountdowns(){var raw=data.date_iso||data.date||data.date_time;var target=raw?new Date(raw).getTime():NaN;document.querySelectorAll('[data-countdown]').forEach(function(node){if(!Number.isFinite(target)){node.textContent='Date to be announced';return}var remaining=Math.max(0,target-Date.now());node.textContent=remaining<=0?'The moment is here.':[Math.floor(remaining/86400000)+'d',Math.floor(remaining%86400000/3600000)+'h',Math.floor(remaining%3600000/60000)+'m',Math.floor(remaining%60000/1000)+'s'].join(' ')});}function bind(){if(document.querySelector('[data-countdown]')&&!countdownTimer)countdownTimer=setInterval(updateCountdowns,1000);updateCountdowns();document.querySelectorAll('*').forEach(function(node){Array.from(node.attributes||[]).forEach(function(attribute){var match=attribute.value.match(/__EINVITE_BIND_([a-z0-9_]+)__/i);if(!match)return;var key=aliases(match[1]);var value=valueOf(key);var safe=url(value);if(attribute.name==='style'&&/image|cover/.test(key)){node.style.backgroundImage=safe?'url(\"'+safe.replace(/[\"']/g,'')+'\")':'';return}var output=/image|cover/.test(key)?(safe||data.image_url||''):attribute.name==='href'?(safe||'#'):(Array.isArray(value)?value.join(' · '):String(value||''));node.setAttribute(attribute.name,output)})});document.querySelectorAll('[data-field],[data-einvite-token]').forEach(function(node){bindNode(node,node.getAttribute('data-field')||node.getAttribute('data-einvite-token'))});var attrs=['groom_name','bride_name','couple_names','host_name','event_name','date_time','date','time','venue','dress_code','timeline','map_url','message','cover_image','image_url','video_url','gallery_images'];attrs.forEach(function(key){document.querySelectorAll('[data-'+key.replace(/_/g,'-')+']').forEach(function(node){bindNode(node,key)})});document.querySelectorAll('[data-optional]').forEach(function(node){var key=node.getAttribute('data-optional');var value=valueOf(key);node.hidden=Array.isArray(value)?value.length===0:!String(value||'').trim()})}function resize(){parent.postMessage({type:'einvite:html-template-resize',revision:revision,height:Math.max(document.documentElement.scrollHeight,document.body.scrollHeight)},'*')}document.querySelectorAll('audio,video').forEach(function(media){media.muted=true});bind();document.addEventListener('click',function(event){var link=event.target.closest&&event.target.closest('.einvite-html-rsvp');if(link){event.preventDefault();parent.postMessage({type:'einvite:html-template-rsvp',revision:revision},'*')}});window.addEventListener('message',function(event){var message=event.data;if(!message||message.revision!==revision)return;if(message.type==='einvite:html-template-viewport'){var viewport=Number(message.height);if(Number.isFinite(viewport))document.documentElement.style.setProperty('--einvite-viewport-height',Math.max(320,viewport)+'px')}if(message.type==='einvite:html-template-sound')document.querySelectorAll('audio,video').forEach(function(media){media.muted=!message.soundOn});if(message.type==='einvite:html-template-data'){var incoming=message.eventPreview||{};data=Object.assign({},data,incoming,{groom_name:incoming.groomName||incoming.groom_name||'',bride_name:incoming.brideName||incoming.bride_name||'',couple_names:incoming.coupleNames!==undefined?incoming.coupleNames:incoming.couple_names!==undefined?incoming.couple_names:[incoming.groomName||incoming.groom_name,incoming.brideName||incoming.bride_name].filter(Boolean).join(' & ')||incoming.title||'',event_name:incoming.eventName||incoming.event_name||'',host_name:incoming.hostName||incoming.host_name||'',video_url:incoming.videoUrl||incoming.video_url||'',date_time:incoming.dateTime||incoming.date_time||incoming.date||'',date_iso:incoming.date||incoming.date_iso||'',dress_code:incoming.dressCode||incoming.dress_code||incoming.dress||'',map_url:incoming.mapUrl||incoming.map_url||'',image_url:incoming.imageUrl||incoming.image_url||'',cover_image:incoming.imageUrl||incoming.cover_image||'',gallery:incoming.gallery||[],agenda:incoming.agenda||[],timeline:incoming.agenda||incoming.timeline||[]});bind();document.dispatchEvent(new CustomEvent('einvite:datachange',{detail:data}));if(message.focusField){var field=keyOf(message.focusField);var map={venue:'venue',map_url:'venue',dress:'dress',dress_code:'dress',message:'story',note:'story',agenda:'schedule',timeline:'schedule',gallery:'gallery',image:'cover-photo',cover_image:'cover-photo',date:'countdown',time:'countdown',date_time:'countdown',rsvp:'rsvp',groom_name:'top',bride_name:'top',event_name:'top',title:'top'};var target=map[field]||field;var node=document.querySelector('[data-preview-section='+target+']')||document.querySelector('[data-section='+target+']')||document.querySelector('[data-field='+target+']')||document.querySelector('[data-einvite-token='+field+']')||document.getElementById(target);if(node)parent.postMessage({type:'einvite:html-template-focus',revision:revision,offset:node.getBoundingClientRect().top+window.scrollY},'*')}resize()}});window.addEventListener('pagehide',function(){if(countdownTimer)clearInterval(countdownTimer)});window.addEventListener('load',resize);if('ResizeObserver'in window)new ResizeObserver(resize).observe(document.documentElement);window.addEventListener('resize',function(){if(window.parent===window)document.documentElement.style.setProperty('--einvite-viewport-height',Math.max(320,window.innerHeight)+'px');resize()});setTimeout(resize,80)})()</script>`;
  const resizeReporterScript = `<script>(function(){var revision=${JSON.stringify(revision)};var frame=0;var lastHeight=0;function report(){if(window.parent===window)return;if(frame)cancelAnimationFrame(frame);frame=requestAnimationFrame(function(){var root=document.documentElement;var body=document.body;if(!root||!body)return;var height=Math.ceil(Math.max(root.scrollHeight,body.scrollHeight,root.offsetHeight,body.offsetHeight,root.getBoundingClientRect().height));if(!Number.isFinite(height)||height<1||height===lastHeight)return;lastHeight=height;parent.postMessage({type:'einvite:html-template-resize',revision:revision,height:height},'*')})}window.addEventListener('load',report);window.addEventListener('resize',report);window.addEventListener('transitionend',report,true);document.addEventListener('einvite:datachange',report);if('ResizeObserver'in window){var ro=new ResizeObserver(report);if(document.documentElement)ro.observe(document.documentElement);if(document.body)ro.observe(document.body)}if('MutationObserver'in window&&document.documentElement){var mo=new MutationObserver(report);mo.observe(document.documentElement,{subtree:true,childList:true,attributes:true,characterData:true})}report();setTimeout(report,120);setTimeout(report,600)})()</script>`;
  document = /<\/body\s*>/i.test(document) ? document.replace(/<\/body\s*>/i, `${bindingScript}${resizeReporterScript}</body>`) : `${document}${bindingScript}${resizeReporterScript}`;
  return document;
}

export type HtmlRsvpPayload = { guestName: string; status: 'ATTENDING' | 'MAYBE' | 'DECLINED'; guestCount: number; email?: string; phone?: string; dietary?: string; message?: string; details?: Record<string, unknown> };

export function HtmlTemplatePreview({ htmlCode, eventPreview, focusField, rsvpHref = '#einvite-rsvp', publicView = false, previewMode = !publicView, title = 'HTML invitation preview', onRsvpRequest, onRsvpSubmit, soundOn = false }: { htmlCode: string; eventPreview?: TemplateEventPreview; rsvpHref?: string; publicView?: boolean; previewMode?: boolean; title?: string; onRsvpRequest?: () => void; onRsvpSubmit?: (payload: HtmlRsvpPayload) => Promise<void>; soundOn?: boolean; focusField?: string }) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  // A srcDoc can report a transient zero/short document height before its
  // styles and fixed opening screen have laid out. Keep a real preview stage
  // visible until the observers report the fully measured document height.
  const [frameHeight, setFrameHeight] = useState(() => Math.max(640, Math.min(900, window.innerHeight)));
  const [viewportHeight, setViewportHeight] = useState(() => Math.max(320, window.innerHeight));
  const revision = useMemo(() => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`, [htmlCode, rsvpHref]);
  const srcDoc = useMemo(() => buildHtmlTemplateDocument(htmlCode, eventPreview, rsvpHref, revision), [htmlCode, rsvpHref, revision]);
  useEffect(() => {
    setFrameHeight(Math.max(640, Math.min(900, viewportHeight)));
  }, [revision, viewportHeight]);
  useEffect(() => {
    const resize = () => setViewportHeight(Math.max(320, window.innerHeight));
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);
  useEffect(() => {
    const syncFrame = () => { const frame = iframeRef.current?.contentWindow; frame?.postMessage({ type: 'einvite:html-template-viewport', revision, height: viewportHeight }, '*'); frame?.postMessage({ type: 'einvite:html-template-data', revision, eventPreview }, '*'); frame?.postMessage({ type: 'einvite:html-template-sound', revision, soundOn }, '*'); if (previewMode) frame?.postMessage({ type: 'einvite:html-template-preview-mode', revision, soundOn }, '*'); if (publicView) frame?.postMessage({ type: 'einvite:html-template-public-mode', revision }, '*'); };
    const handleMessage = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow || event.data?.revision !== revision) return;
      if (event.data?.type === 'einvite:html-template-resize') {
        const height = Number(event.data.height);
        if (Number.isFinite(height) && height > 0) setFrameHeight(Math.max(640, Math.min(10000, Math.ceil(height))));
      } else if (event.data?.type === 'einvite:html-template-rsvp') onRsvpRequest?.();
      else if (event.data?.type === 'einvite:html-template-rsvp-submit') {
        const frame = iframeRef.current?.contentWindow;
        const requestId = String(event.data.requestId || '');
        const payload = event.data.payload as HtmlRsvpPayload | undefined;
        if (!frame || !payload || !onRsvpSubmit) {
          frame?.postMessage({ type: 'einvite:html-template-rsvp-result', revision, requestId, ok: false, error: 'RSVP service is unavailable. Please try again from the published invitation.' }, '*');
        } else {
          void onRsvpSubmit(payload).then(
            () => frame.postMessage({ type: 'einvite:html-template-rsvp-result', revision, requestId, ok: true }, '*'),
            (error: unknown) => frame.postMessage({ type: 'einvite:html-template-rsvp-result', revision, requestId, ok: false, error: error instanceof Error ? error.message : 'We could not save your RSVP. Please try again.' }, '*'),
          );
        }
      }
      else if (event.data?.type === 'einvite:html-template-focus') {
        const iframe = iframeRef.current;
        const offset = Number(event.data.offset);
        let scrollParent = iframe?.parentElement;
        while (scrollParent && scrollParent.scrollHeight <= scrollParent.clientHeight + 2) scrollParent = scrollParent.parentElement;
        if (iframe && scrollParent && Number.isFinite(offset)) {
          const scale = iframe.offsetHeight ? iframe.getBoundingClientRect().height / iframe.offsetHeight : 1;
          const relativeTop = iframe.getBoundingClientRect().top - scrollParent.getBoundingClientRect().top + scrollParent.scrollTop + offset * scale;
          scrollParent.scrollTo({ top: Math.max(0, relativeTop - scrollParent.clientHeight * 0.3), behavior: 'smooth' });
        }
      }
    };
    window.addEventListener('message', handleMessage);
    syncFrame();
    return () => window.removeEventListener('message', handleMessage);
  }, [eventPreview, onRsvpRequest, previewMode, revision, soundOn, srcDoc, viewportHeight]);
  useEffect(() => { if (focusField) iframeRef.current?.contentWindow?.postMessage({ type: 'einvite:html-template-data', revision, eventPreview, focusField }, '*'); }, [eventPreview, focusField, revision]);
  return <div className={publicView ? 'w-full overflow-hidden' : 'w-full overflow-hidden rounded-lg bg-white'}>
    <iframe ref={iframeRef} title={title} srcDoc={srcDoc} sandbox="allow-scripts allow-popups" scrolling="no" onLoad={() => { const frame = iframeRef.current?.contentWindow; frame?.postMessage({ type: 'einvite:html-template-viewport', revision, height: viewportHeight }, '*'); frame?.postMessage({ type: 'einvite:html-template-data', revision, eventPreview }, '*'); frame?.postMessage({ type: 'einvite:html-template-sound', revision, soundOn }, '*'); if (previewMode) frame?.postMessage({ type: 'einvite:html-template-preview-mode', revision, soundOn }, '*'); if (publicView) frame?.postMessage({ type: 'einvite:html-template-public-mode', revision }, '*'); }} className="block w-full overflow-hidden border-0 bg-white" style={{ height: frameHeight, overflow: 'hidden' }} />
  </div>;
}

function record(value: JsonValue | undefined): Record<string, JsonValue> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, JsonValue> : {};
}
function text(value: JsonValue | undefined, fallback = ''): string {
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const object = value as Record<string, JsonValue>;
    for (const key of ['text', 'title', 'name', 'label', 'description', 'type']) if (object[key] !== undefined) return text(object[key]);
  }
  return fallback;
}
function entries(value: JsonValue | undefined): string[] {
  if (Array.isArray(value)) return value.map(item => text(item, item && typeof item === 'object' ? JSON.stringify(item) : '')).filter(Boolean);
  if (typeof value === 'string') return value.split(/[,\n]/).map(item => item.trim()).filter(Boolean);
  return [];
}
function metadataEntries(value: JsonValue | undefined): string[] {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return Object.entries(value).map(([key, item]) => `${key.replace(/[_-]/g, ' ')}: ${text(item, JSON.stringify(item))}`);
  }
  return entries(value);
}

export function TemplateConfigPreview({ config, syntaxError = '', fallbackImage = '', eventPreview, focusField, publicView = false, externalScroll = false }: { config: TemplateConfig; syntaxError?: string; fallbackImage?: string; eventPreview?: TemplateEventPreview; focusField?: string; publicView?: boolean; externalScroll?: boolean }) {
  const previewScrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!focusField) return; const field = focusField.toLowerCase(); const section = /date/.test(field) ? 'date' : /venue|map/.test(field) ? 'venue' : /dress/.test(field) ? 'dress' : /message|note/.test(field) ? 'message' : /agenda|timeline/.test(field) ? 'timeline' : /gallery/.test(field) ? 'gallery' : /image|cover/.test(field) ? 'hero' : /rsvp|guest|email|phone|response|status/.test(field) ? 'rsvp' : 'hero'; previewScrollRef.current?.querySelector<HTMLElement>(`[data-preview-section="${section}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, [focusField]);
  const root = config;
  const components = record(root.components);
  const cover = record(components.cover);
  const interior = record(components.interior);
  const envelope = record(components.envelope);
  const rsvp = record(components.RSVP_card);
  const theme = record(root.theme);
  const style = record(root.style);
  const typography = record(theme.typography);
  const fonts = record(theme.fonts);
  const dims = record(root.dimensions);
  const background = text(cover.color, text(theme.background, '#f7f4ee'));
  const accent = text(theme.accent, text(envelope.color, '#68734a'));
  const configuredCoverText = entries(cover.text);
  const coverText = eventPreview?.title !== undefined
    ? eventPreview.title.trim()
      ? configuredCoverText.length > 1 ? [...configuredCoverText.slice(0, -1), eventPreview.title.trim()] : [eventPreview.title.trim()]
      : configuredCoverText.slice(0, -1)
    : configuredCoverText;
  const embellishments = entries(cover.embellishments);
  const interiorText = entries(interior.text_blocks);
  const elements = [...entries(interior.elements), ...entries(interior.figures)];
  const interiorColors = record(interior.colors);
  const rawScenes = root.scenes ?? root.scene;
  const scenes = Array.isArray(rawScenes) ? rawScenes : rawScenes ? [rawScenes] : [];
  const animationMetadata = root.animations ?? root.animation ?? root.motion ?? record(components.interior).animations;
  const motionItems = metadataEntries(animationMetadata);
  const dimensionMetadata = metadataEntries(root.dimensions);
  const width = Math.max(260, Math.min(960, Number(dims.width) || 760));
  const height = Math.max(320, Math.min(1200, Number(dims.height) || 980));
  const fontFamily = text(typography.body, text(theme.font_family, text(theme.font, text(fonts.body, text(style.font_family, 'Georgia, serif')))));
  const headingFont = text(typography.heading, text(fonts.heading, text(cover.font, fontFamily)));
  const categoryLabel = text(root.event_type, text(root.category, text(theme.name, 'Invitation')));
  const mood = text(style.mood);
  const configuredCoverImage = safeTemplateUrl(text(cover.imageUrl, text(cover.image_url, text(cover.image, ''))));
  const eventCoverImage = eventPreview?.imageUrl === undefined ? '' : safeTemplateUrl(eventPreview.imageUrl);
  const coverImage = eventPreview?.imageUrl !== undefined ? eventCoverImage : configuredCoverImage || safeTemplateUrl(fallbackImage);
  const eventDate = eventPreview?.date ? new Date(eventPreview.date) : null;
  const formattedDate = eventDate && Number.isFinite(eventDate.getTime())
    ? eventDate.toLocaleString(undefined, { dateStyle: 'long', timeStyle: 'short' })
    : eventPreview?.date;
  const agendaPreview = formatAgenda(eventPreview?.agenda);
  const isPremiumTemplate = /premium|primium/i.test(`${eventPreview?.templateId || ''} ${eventPreview?.templateName || ''} ${eventPreview?.templateRenderer || ''}`);
  const [countdownNow, setCountdownNow] = useState(() => Date.now());
  useEffect(() => {
    if (!isPremiumTemplate || !eventPreview?.date || !Number.isFinite(new Date(eventPreview.date).getTime())) return;
    const timer = window.setInterval(() => setCountdownNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [isPremiumTemplate, eventPreview?.date]);
  const countdownTarget = eventPreview?.date ? new Date(eventPreview.date).getTime() : NaN;
  const countdownParts = Number.isFinite(countdownTarget) ? [
    Math.floor(Math.max(0, countdownTarget - countdownNow) / 86400000),
    Math.floor(Math.max(0, countdownTarget - countdownNow) % 86400000 / 3600000),
    Math.floor(Math.max(0, countdownTarget - countdownNow) % 3600000 / 60000),
    Math.floor(Math.max(0, countdownTarget - countdownNow) % 60000 / 1000),
  ] : null;
  let safeMapUrl = '';
  try {
    const mapUrl = new URL(eventPreview?.mapUrl || '');
    if (mapUrl.protocol === 'http:' || mapUrl.protocol === 'https:') safeMapUrl = mapUrl.toString();
  } catch { /* Hide incomplete or invalid map URLs in the preview. */ }

  return <section className={`min-w-0 ${publicView ? 'mx-auto w-full max-w-5xl' : 'rounded-xl border border-[#dfe5d5] bg-[#f6f7f2] p-3'}`} aria-label={publicView ? 'Invitation design' : 'Template configuration preview'}>
    {!publicView && <div className="mb-2 flex items-center justify-between"><div><p className="text-xs font-semibold uppercase tracking-wider text-[#526947]">{eventPreview ? 'Live template preview' : 'JSON live preview'}</p><p className="text-[11px] text-[#748068]">{eventPreview ? 'Saved design with your current event details' : 'Rendered from current configuration'}</p></div></div>}
    {syntaxError && <p id="template-json-error" role="status" className="mb-2 rounded-md bg-amber-50 px-2 py-1.5 text-xs text-amber-800">JSON syntax issue — showing the last valid preview. {syntaxError}</p>}
    <div ref={previewScrollRef} className={publicView || externalScroll ? 'overflow-visible' : 'max-h-[65vh] overflow-auto rounded-lg bg-[#e9ece4] p-3'}>
        <article className="mx-auto overflow-hidden border shadow-lg" style={{ width: `min(100%, ${width}px)`, minHeight: `${Math.min(height, 1200)}px`, borderColor: text(style.border, '#d8c89b'), borderRadius: `${Math.max(0, Math.min(32, Number(style.radius) || 18))}px`, background: text(interiorColors.background, '#fbfaf6'), color: text(theme.text, '#33352c'), fontFamily }}>
        <div data-preview-section="hero" className="relative flex min-h-[240px] flex-col items-center justify-center overflow-hidden px-6 py-8 text-center" style={{ background: coverImage ? `linear-gradient(#0002,#0005),url("${coverImage.replace(/"/g, '')}") center/cover, ${background}` : background, color: text(cover.text_color, text(theme.text, '#33352c')) }}>
          <span className="absolute inset-3 rounded-md border opacity-70" style={{ borderColor: accent }} />
          <span className="relative text-[10px] uppercase tracking-[.28em] opacity-70">{categoryLabel}{mood ? ` · ${mood}` : ` · ${text(cover.material, 'Invitation cover')}`}</span>
          {coverText.map((line, index) => <p key={`${index}-${line}`} className={`relative mt-3 font-serif ${index === 0 ? 'text-2xl sm:text-4xl' : 'text-lg sm:text-2xl'}`} style={{ fontFamily: headingFont }}>{line}</p>)}
          {!coverText.length && eventPreview?.title === undefined && <p className="relative mt-4 font-serif text-3xl">Your invitation</p>}
          {embellishments.length > 0 && <div className="relative mt-4 flex flex-wrap justify-center gap-2">{embellishments.map((item, index) => <span key={`${index}-${item}`} className="rounded-full border px-2 py-1 text-[10px]" style={{ borderColor: accent }}>{item}</span>)}</div>}
        </div>
        {eventPreview?.videoUrl && safeTemplateUrl(eventPreview.videoUrl) && <video data-preview-section="video" controls playsInline preload="metadata" poster={coverImage || undefined} src={safeTemplateUrl(eventPreview.videoUrl)} className="block max-h-[min(60vh,520px)] w-full bg-black object-contain" aria-label="Invitation video" />}
        <div className="space-y-4 p-5 sm:p-7">
          <div className="flex items-center justify-between border-b pb-2 text-xs uppercase tracking-widest" style={{ borderColor: accent, color: accent }}><span>{text(interior.pop_up_structure, 'Inside the invitation')}</span><span>{text(interior.lighting, 'Soft light')}</span></div>
          {interiorText.map((line, index) => <p key={`${index}-${line}`} className="text-center font-serif text-lg">{line}</p>)}
          {eventPreview && <section data-preview-section="date" className="mx-auto max-w-xl space-y-3 border-y py-5 text-center" style={{ borderColor: accent }} aria-label="Live event details">
            {eventPreview.message?.trim() && <blockquote data-preview-section="message" className="font-serif text-base italic">“{eventPreview.message.trim()}”</blockquote>}
            <div className="grid gap-2 text-sm sm:grid-cols-2">
              {formattedDate && <p><span className="block text-[10px] font-semibold uppercase tracking-widest" style={{ color: accent }}>Date &amp; time</span>{formattedDate}</p>}
              {eventPreview.venue?.trim() && <p data-preview-section="venue"><span className="block text-[10px] font-semibold uppercase tracking-widest" style={{ color: accent }}>Venue</span>{eventPreview.venue.trim()}</p>}
              {eventPreview.hostName?.trim() && <p><span className="block text-[10px] font-semibold uppercase tracking-widest" style={{ color: accent }}>Hosted by</span>{eventPreview.hostName.trim()}</p>}
              {eventPreview.dress?.trim() && <p data-preview-section="dress"><span className="block text-[10px] font-semibold uppercase tracking-widest" style={{ color: accent }}>Dress code</span>{eventPreview.dress.trim()}</p>}
            </div>
            {(eventPreview.age?.trim() || eventPreview.years?.trim()) && <p className="text-xs font-semibold uppercase tracking-widest" style={{ color: accent }}>{eventPreview.age?.trim() ? `Celebrating ${eventPreview.age.trim()}` : `Celebrating ${eventPreview.years?.trim()} years together`}</p>}
            {isPremiumTemplate && <div className="rounded-lg border px-3 py-2" style={{ borderColor: accent, color: accent }}><p className="text-[10px] font-semibold uppercase tracking-[.18em]">Until Forever</p><p className="mt-1 text-xs">{countdownParts ? countdownParts.map((part, index) => `${part}${['d', 'h', 'm', 's'][index]}`).join(' · ') : 'Date to be announced'}</p></div>}
            {agendaPreview && <p data-preview-section="timeline" className="text-xs" style={{ color: accent }}>{agendaPreview}</p>}
            {safeMapUrl && <a href={safeMapUrl} target="_blank" rel="noreferrer" className="inline-block text-xs underline underline-offset-2" style={{ color: accent }}>View directions</a>}
          </section>}
          {elements.length > 0 && <div className="grid gap-2 sm:grid-cols-2">{elements.map((line, index) => <div key={`${index}-${line}`} className="rounded-lg border p-3 text-sm" style={{ borderColor: accent }}>{line}</div>)}</div>}
          <div className="flex flex-wrap justify-center gap-2">{Object.entries(interiorColors).map(([name, value]) => <span key={name} className="rounded-full border px-2 py-1 text-[10px]" style={{ borderColor: accent }}>{name}: {text(value)}</span>)}</div>
          {scenes.length > 0 && <section className="space-y-2" aria-label="Configured invitation scenes">{scenes.map((scene, index) => {
            const sceneRecord = record(scene);
            const sceneElements = metadataEntries(sceneRecord.elements ?? sceneRecord.objects ?? sceneRecord.pop_up_elements);
            const surface = text(sceneRecord.background, text(sceneRecord.color, text(sceneRecord.surface, text(interiorColors.background, '#fbfaf6'))));
            return <article key={`${text(sceneRecord.id, text(sceneRecord.name, String(index)))}-${index}`} className="rounded-lg border p-3 text-sm shadow-sm" style={{ borderColor: accent, background: surface }}>
              <h3 className="font-serif text-base">{text(sceneRecord.title, text(sceneRecord.name, text(sceneRecord.type, `Scene ${index + 1}`)))}</h3>
              {text(sceneRecord.description) && <p className="mt-1 text-xs">{text(sceneRecord.description)}</p>}
              {sceneElements.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{sceneElements.map((item, itemIndex) => <span key={`${item}-${itemIndex}`} className="rounded-full border bg-white/60 px-2 py-1 text-[10px]">{item}</span>)}</div>}
            </article>;
          })}</section>}
          {(motionItems.length > 0 || dimensionMetadata.length > 0) && <details className="rounded-lg border p-3 text-xs" style={{ borderColor: accent }}>
            <summary className="cursor-pointer font-semibold uppercase tracking-wider" style={{ color: accent }}>3D, dimensions &amp; motion settings</summary>
            {!!dimensionMetadata.length && <p className="mt-2">{dimensionMetadata.join(' · ')}</p>}
            {!!motionItems.length && <ul className="mt-2 space-y-1">{motionItems.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul>}
          </details>}
          {Object.keys(envelope).length > 0 && <div className="rounded-lg p-3 text-center text-sm" style={{ background: text(envelope.color, accent), color: text(envelope.text_color, '#fff') }}>{text(envelope.text, 'Envelope')} · {text(envelope.material, 'paper')}</div>}
          {Object.keys(rsvp).length > 0 && <div data-preview-section="rsvp" className="rounded-lg border p-3 text-center text-xs uppercase tracking-widest" style={{ background: text(rsvp.color, '#f2eddf'), borderColor: accent, color: text(rsvp.text_color, accent) }}>{text(rsvp.text, 'Please reply at your convenience')}</div>}
          {!!eventPreview?.gallery?.length && <div data-preview-section="gallery" className="grid grid-cols-3 gap-2">{eventPreview.gallery.slice(0, 8).map((src, index) => <img key={`${src}-${index}`} src={src} alt={`Invitation gallery ${index + 1}`} className="aspect-square w-full rounded-md object-cover" />)}</div>}
        </div>
      </article>
    </div>
  </section>;
}
