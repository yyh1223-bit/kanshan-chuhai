/* 线上服务地址。本地调试时改成 http://127.0.0.1:4173 。 */
const server = 'https://kanshan.rgsga.xyz';
const connection = document.getElementById('connection');
const status = document.getElementById('status');
const retry = document.getElementById('retry');
const views = document.getElementById('views');
const brief = document.getElementById('brief');
const pet = document.getElementById('pet');
const showBrief = document.getElementById('show-brief');
const showPet = document.getElementById('show-pet');

function switchView(petSelected) {
  if (petSelected && !pet.hasAttribute('src')) pet.src = server + '/pet';
  brief.hidden = petSelected;
  pet.hidden = !petSelected;
  showBrief.setAttribute('aria-pressed', String(!petSelected));
  showPet.setAttribute('aria-pressed', String(petSelected));
}

async function connect() {
  retry.hidden = true;
  status.textContent = '正在连接本地日报服务…';
  try {
    const response = await fetch(server + '/api/health', {
      cache: 'no-store',
      signal: AbortSignal.timeout(5000)
    });
    if (!response.ok || response.headers.get('x-powered-by') !== 'kanshan-chuhai') {
      throw new Error('日报服务未就绪');
    }

    brief.src = server + '/daily-brief/?embedded=1';
    views.hidden = false;
    switchView(false);
    connection.hidden = true;
  } catch {
    status.textContent = '暂时无法连接出海服务。请确认 https://kanshan.rgsga.xyz 可访问，再点重试。';
    retry.hidden = false;
  }
}

retry.addEventListener('click', connect);
showBrief.addEventListener('click', () => switchView(false));
showPet.addEventListener('click', () => switchView(true));
connect();
