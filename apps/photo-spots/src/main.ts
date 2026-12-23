// 入口：哈希路由。地址形如 #/spot/brooklyn、#/card/bridge-legs、#/guide/bridge-legs?mode=sim。
import './ui/style.css';
import { cardPage, homePage, notFound, spotPage } from './ui/pages/browse.ts';
import { guidePage } from './ui/pages/guide.ts';
import { reviewPage } from './ui/pages/review.ts';
import { importPage } from './ui/pages/import.ts';
import { fieldPage } from './ui/pages/field.ts';

const root = document.getElementById('app')!;
let dispose: (() => void) | null = null;

function route() {
  dispose?.();
  dispose = null;
  const raw = location.hash.replace(/^#\/?/, '');
  const [path, qs = ''] = raw.split('?');
  const params = new URLSearchParams(qs);
  const [page, id] = path.split('/');
  document.body.dataset.page = page || 'home';
  window.scrollTo(0, 0);
  switch (page) {
    case '':
    case undefined:
      dispose = homePage(root);
      break;
    case 'spot':
      dispose = spotPage(root, id) ?? null;
      break;
    case 'card':
      dispose = cardPage(root, id) ?? null;
      break;
    case 'guide':
      dispose = guidePage(root, id, params);
      break;
    case 'review':
      reviewPage(root);
      break;
    case 'import':
      importPage(root);
      break;
    case 'field':
      dispose = fieldPage(root);
      break;
    default:
      notFound(root);
  }
}

window.addEventListener('hashchange', route);
route();
