function pretty(value) {
  if (typeof value !== 'string') return JSON.stringify(value, null, 2)
  try { return JSON.stringify(JSON.parse(value), null, 2) }
  catch { return value }
}

function curl(r) {
  const quote = s => "'" + String(s).replaceAll("'", "'\\''") + "'"
  const parts = ['curl --globoff -X', quote(r.method), quote(r.url)]
  for (const [k,v] of Object.entries(r.headers)) {
    if (!/^(:|host$|content-length$|connection$|accept-encoding$)/i.test(k))
      parts.push('-H', quote(k + ': ' + v))
  }
  if (r.payload != null) parts.push('--data-raw', quote(r.payload))
  return parts.join(' ')
}

function diff(a,b) {
  const lines = []
  function walk(x,y,path) {
    if (Object.is(x,y)) return
    if (x && y && typeof x === 'object' && typeof y === 'object' && Array.isArray(x) === Array.isArray(y)) {
      for (const k of new Set([...Object.keys(x),...Object.keys(y)]))
        walk(Object.hasOwn(x,k)?x[k]:undefined,Object.hasOwn(y,k)?y[k]:undefined,path+'/'+k.replaceAll('~','~0').replaceAll('/','~1'))
    } else {
      lines.push(path)
      if (x !== undefined) lines.push('- '+JSON.stringify(x))
      if (y !== undefined) lines.push('+ '+JSON.stringify(y))
    }
  }
  function model(r) {
    function parse(v) { try {return JSON.parse(v)} catch {return v} }
    return {Méthode:r.method, URL:r.url, Headers:r.headers, Payload:parse(r.payload),
      Statut:r.status, Réponse:parse(r.body), 'Headers réponse':r.responseHeaders, 'Temps (ms)':r.ms, Erreur:r.error}
  }
  walk(model(a),model(b),'')
  return lines
}
