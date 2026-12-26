// Medidor de visitas propio. Avisa cuatro pasos, una vez por visita: entro, vio el circuito de ventas,
// abrio el formulario y lo mando. Va a capta.ar/api/embudo y se ve en el panel: Plataforma > Landing.
//
// Sin datos personales: los ids son al azar y lo que se escribe en el formulario no pasa por aca.
// Nunca rompe la pagina: sin almacenamiento o sin red, simplemente no mide.
(() => {
  if (location.hostname !== 'somos.capta.ar') return;
  const MEDIA_HORA = 30 * 60 * 1000;
  const id = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
  const leer = (a, k) => { try { return JSON.parse(a.getItem(k) || 'null'); } catch { return null; } };
  const guardar = (a, k, v) => { try { a.setItem(k, JSON.stringify(v)); } catch { /* no se mide */ } };

  // De donde llego: solo las marcas de campaña de la URL y el sitio anterior, sin su ruta.
  function llegadaActual() {
    const todo = new URLSearchParams(location.search);
    const q = new URLSearchParams();
    for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'src', 'fbclid', 'gclid', 'gbraid', 'wbraid']) {
      if (todo.get(k)) q.set(k, todo.get(k).slice(0, 80));
    }
    let ref = '';
    try { ref = new URL(document.referrer).origin; } catch { /* sin referrer */ }
    return { q: q.toString(), ref: ref === location.origin ? '' : ref };
  }

  function sesion() {
    const ahora = Date.now();
    let s = leer(sessionStorage, 'capta_landing');
    if (!s || ahora - s.ultima > MEDIA_HORA) {
      const llegada = llegadaActual();
      s = { id: id(), llegada, antes: leer(localStorage, 'capta_landing_llegada'), pagina: location.pathname, pasos: [] };
      if (llegada.q || llegada.ref) guardar(localStorage, 'capta_landing_llegada', { ...llegada, at: ahora });
    }
    s.ultima = ahora;
    return s;
  }

  function medir(evento, interes) {
    try {
      const s = sesion();
      const nuevo = !s.pasos.includes(evento);
      if (nuevo) s.pasos.push(evento);
      guardar(sessionStorage, 'capta_landing', s);
      if (!nuevo) return;
      let visitante = leer(localStorage, 'capta_landing_visitante');
      if (!visitante) guardar(localStorage, 'capta_landing_visitante', visitante = id());
      fetch('https://capta.ar/api/embudo', {
        method: 'POST',
        mode: 'no-cors',
        keepalive: true,
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify({ sitio: 'landing', evento, interes, sesion: s.id, visitante, pagina: s.pagina, llegada: s.llegada, antes: s.antes }),
      }).catch(() => {});
    } catch { /* nunca rompe la pagina */ }
  }
  window.medirCapta = medir;
  medir('visita');

  const titulo = document.getElementById('circuito-heading');
  if (titulo && 'IntersectionObserver' in window) {
    // Un segundo a la vista: pasar de largo con el dedo no es haberlo visto.
    let espera;
    const mira = new IntersectionObserver(([e]) => {
      clearTimeout(espera);
      if (e.isIntersecting) espera = setTimeout(() => { medir('circuito'); mira.disconnect(); }, 1000);
    }, { threshold: 0.5 });
    mira.observe(titulo);
  }
})();
