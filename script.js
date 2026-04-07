let files = [];
let activeFile = null;
let parsedData = null;
let chartInstances = [];

function getCorrelation(x, y) {
    const n = x.length;
    const meanX = x.reduce((a,b)=>a+b,0) / n;
    const meanY = y.reduce((a,b)=>a+b,0) / n;

    let num = 0, denX = 0, denY = 0;

    for (let i = 0; i < n; i++) {
        const dx = x[i] - meanX;
        const dy = y[i] - meanY;
        num += dx * dy;
        denX += dx * dx;
        denY += dy * dy;
    }

    return num / Math.sqrt(denX * denY);
}

function correlationMatrix(data, numCols) {
    const matrix = [];

    numCols.forEach(col1 => {
        const row = {};
        const x = data.map(r => parseFloat(r[col1])).filter(v => !isNaN(v));

        numCols.forEach(col2 => {
            const y = data.map(r => parseFloat(r[col2])).filter(v => !isNaN(v));

            if (x.length === y.length && x.length > 2) {
                row[col2] = getCorrelation(x, y);
            } else {
                row[col2] = 0;
            }
        });

        matrix.push({ col: col1, values: row });
    });

    return matrix;
}

function detectOutliers(data, col) {
    const vals = data.map(r => parseFloat(r[col])).filter(v => !isNaN(v));
    const mean = vals.reduce((a,b)=>a+b,0) / vals.length;

    const std = Math.sqrt(
        vals.reduce((a,b)=>a + (b - mean)**2, 0) / vals.length
    );

    return vals.filter(v => Math.abs(v - mean) > 3 * std).length;
}

const hamburger = document.getElementById('hamburger');
const mobileMenu = document.getElementById('mobile-menu');
function closeMobileMenu() {
    mobileMenu.classList.remove('open');
}

const uploadZone = document.getElementById('upload-zone');
const fileInput = document.getElementById('file-input');

uploadZone.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    fileInput.click();
});
uploadZone.addEventListener('dragover', e => {
    e.preventDefault();
    e.stopPropagation();
    uploadZone.classList.add('drag-over');
});
uploadZone.addEventListener('dragleave', (e) => {
    e.stopPropagation();
    uploadZone.classList.remove('drag-over');
});
uploadZone.addEventListener('drop', e => {
    e.preventDefault();
    e.stopPropagation();
    uploadZone.classList.remove('drag-over');
    handleFiles(e.dataTransfer.files);
});
fileInput.addEventListener('change', e => {
    if (e.target.files && e.target.files.length > 0) {
        handleFiles(e.target.files);
    }
    fileInput.value = '';
});

function handleFiles(list) {
    Array.from(list).forEach(f => { if (!files.find(x => x.name === f.name)) files.push(f); });
    renderFileList();
    if (!activeFile && files.length) loadFile(files[0]);
}

function renderFileList() {
    const el = document.getElementById('file-list');
    if (!files.length) {
        el.innerHTML = '<div style="font-size:12px;color:var(--text3);text-align:center;padding:12px 0">nenhum arquivo ainda</div>';
        return;
    }
    el.innerHTML = files.map((f, i) => {
        const ext = f.name.split('.').pop().toLowerCase();
        const size = f.size < 1024 ? f.size + 'B' : f.size < 1048576 ? Math.round(f.size / 1024) + 'KB' : (f.size / 1048576).toFixed(1) + 'MB';
        const active = activeFile && activeFile.name === f.name ? 'active' : '';
        return `<div class="file-item ${active}" onclick="loadFile(files[${i}])">
        <div class="ficon ${ext}">${ext.toUpperCase()}</div>
        <div class="finfo">
          <div class="fname">${f.name}</div>
          <div class="fmeta">${size}</div>
        </div>
        <button class="fremove" onclick="removeFile(event,${i})">×</button>
      </div>`;
    }).join('');
}

function removeFile(e, i) {
    e.stopPropagation();
    const wasActive = activeFile && activeFile.name === files[i].name;
    files.splice(i, 1);
    if (wasActive) {
        activeFile = null; parsedData = null;
        if (files.length) loadFile(files[0]);
        else {
            document.getElementById('dash-content').innerHTML = `<div class="empty-state"><div class="empty-icon-big">🔬</div><h2>pronto para analisar</h2><p>carregue um arquivo para começar.</p></div>`;
            document.getElementById('status-badge').textContent = 'aguardando arquivo';
            document.getElementById('status-badge').style.cssText = '';
        }
    }
    renderFileList();
}

function loadFile(file) {
    activeFile = file;
    renderFileList();
    const r = new FileReader();
    r.onload = e => parse(e.target.result, file);
    r.readAsText(file);
}

function parse(text, file) {
    const ext = file.name.split('.').pop().toLowerCase();
    try {
        if (ext === 'json') {
            let d = JSON.parse(text);
            if (!Array.isArray(d)) d = [d];
            parsedData = d;
        } else {
            const sep = ext === 'tsv' ? '\t' : ',';
            const lines = text.trim().split(/\r?\n/);
            const headers = lines[0].split(sep).map(h => h.trim().replace(/^"|"$/g, ''));
            parsedData = lines.slice(1).filter(l => l.trim()).map(line => {
                const vals = splitCsvLine(line, sep);
                const obj = {};
                headers.forEach((h, i) => { obj[h] = vals[i] !== undefined ? vals[i].trim().replace(/^"|"$/g, '') : ''; });
                return obj;
            });
        }
        const sb = document.getElementById('status-badge');
        sb.textContent = parsedData.length.toLocaleString('pt-BR') + ' registros';
        sb.style.color = 'var(--green)';
        sb.style.background = 'rgba(74,222,128,0.1)';
        sb.style.border = '1px solid rgba(74,222,128,0.2)';
        renderDashboard(file);
    } catch (err) {
        document.getElementById('dash-content').innerHTML = `<div class="empty-state"><div class="empty-icon-big">⚠️</div><h2>erro ao analisar</h2><p>${err.message}</p></div>`;
    }
}

function splitCsvLine(line, sep) {
    if (sep !== ',') return line.split(sep);
    const result = []; let cur = ''; let inQ = false;
    for (let i = 0; i < line.length; i++) {
        if (line[i] === '"') { inQ = !inQ; }
        else if (line[i] === ',' && !inQ) { result.push(cur); cur = ''; }
        else { cur += line[i]; }
    }
    result.push(cur);
    return result;
}

function inferTypes(data) {
    if (!data || !data.length) return {};
    const cols = Object.keys(data[0]);
    const types = {};
    cols.forEach(col => {
        const samples = data.slice(0, 80).map(r => r[col]).filter(v => v !== '' && v != null);
        if (!samples.length) { types[col] = 'string'; return; }
        const numOk = samples.filter(v => !isNaN(parseFloat(v)) && isFinite(+v)).length;
        const dateOk = samples.filter(v => isNaN(+v) && !isNaN(Date.parse(v))).length;
        const boolOk = samples.filter(v => ['true', 'false', 'yes', 'no', '0', '1', 'sim', 'não'].includes(String(v).toLowerCase())).length;
        if (numOk / samples.length > 0.8) types[col] = 'number';
        else if (dateOk / samples.length > 0.5) types[col] = 'date';
        else if (boolOk / samples.length > 0.8) types[col] = 'boolean';
        else types[col] = 'string';
    });
    return types;
}

function getStats(data, col) {
    const vals = data.map(r => parseFloat(r[col])).filter(v => !isNaN(v));
    if (!vals.length) return null;
    vals.sort((a, b) => a - b);
    const sum = vals.reduce((a, b) => a + b, 0);
    const mean = sum / vals.length;
    const mid = Math.floor(vals.length / 2);
    const median = vals.length % 2 ? vals[mid] : (vals[mid - 1] + vals[mid]) / 2;
    const variance = vals.reduce((a, b) => a + (b - mean) ** 2, 0) / vals.length;
    return { min: vals[0], max: vals[vals.length - 1], mean, median, std: Math.sqrt(variance), count: vals.length, sum };
}

function getMissing(data, col) {
    return data.filter(r => r[col] === '' || r[col] == null).length;
}

function topValues(data, col, n = 6) {
    const counts = {};
    data.forEach(r => { const v = String(r[col] || ''); counts[v] = (counts[v] || 0) + 1; });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, n);
}

function destroyCharts() {
    chartInstances.forEach(c => { try { c.destroy(); } catch (e) { } });
    chartInstances = [];
}

function renderDashboard(file) {
    destroyCharts();
    const data = parsedData;
    const types = inferTypes(data);
    const cols = Object.keys(types);
    const numCols = cols.filter(c => types[c] === 'number');
    const corr = correlationMatrix(data, numCols);
    const strCols = cols.filter(c => types[c] === 'string');
    const missing = cols.reduce((a, c) => a + getMissing(data, c), 0);
    const totalCells = data.length * cols.length;
    const completeness = totalCells ? Math.round((1 - missing / totalCells) * 100) : 100;

    let html = '';
    html += `<div class="metrics-row">
      <div class="metric-card">
        <div class="metric-label">linhas</div>
        <div class="metric-val">${data.length.toLocaleString('pt-BR')}</div>
        <div class="metric-sub">registros totais</div>
      </div>
      <div class="metric-card">
        <div class="metric-label">colunas</div>
        <div class="metric-val">${cols.length}</div>
        <div class="metric-sub">${numCols.length} numéricas · ${strCols.length} texto</div>
      </div>
      <div class="metric-card">
        <div class="metric-label">completude</div>
        <div class="metric-val">${completeness}%</div>
        <span class="metric-badge ${completeness >= 95 ? 'good' : completeness >= 80 ? 'warn' : 'bad'}">${completeness >= 95 ? 'excelente' : completeness >= 80 ? 'moderado' : 'baixo'}</span>
      </div>
      <div class="metric-card">
        <div class="metric-label">ausentes</div>
        <div class="metric-val">${missing.toLocaleString('pt-BR')}</div>
        <div class="metric-sub">${Math.round(missing / totalCells * 100)}% do total</div>
      </div>
    </div>`;
    const schemaRows = cols.map(c => {
        const m = getMissing(data, c);
        const pct = Math.round((1 - m / data.length) * 100);
        const tLabel = types[c];
        const tCls = { number: 'type-num', string: 'type-str', date: 'type-date', boolean: 'type-bool' }[tLabel] || 'type-str';
        let preview = '';
        if (types[c] === 'number') {
            const s = getStats(data, c);
            preview = s ? `μ=${s.mean.toFixed(2)} σ=${s.std.toFixed(2)}` : '—';
        } else {
            const top = topValues(data, c, 2);
            preview = top.map(([v, n]) => `${v}(${n})`).join(', ');
        }
        return `<tr>
        <td>${c}</td>
        <td><span class="type-badge ${tCls}">${tLabel}</span></td>
        <td>${data.length - m} / ${data.length}</td>
        <td><div class="fill-bar-wrap"><div class="fill-bar-bg"><div class="fill-bar" style="width:${pct}%"></div></div><span style="font-size:10px;color:var(--text3)">${pct}%</span></div></td>
        <td class="preview-cell" title="${preview}">${preview}</td>
      </tr>`;
    }).join('');

    const previewRows = data.slice(0, 8).map(row => `<tr>${cols.map(c => { const v = row[c] ?? ''; return `<td title="${String(v).replace(/"/g, '&quot;')}">${v}</td>`; }).join('')}</tr>`).join('');

    const statsRows = numCols.map(c => {
        const s = getStats(data, c);
        if (!s) return '';
        const fmt = n => n.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
        return `<tr><td>${c}</td><td>${fmt(s.min)}</td><td>${fmt(s.max)}</td><td>${s.mean.toFixed(2)}</td><td>${s.median.toFixed(2)}</td><td>${s.std.toFixed(2)}</td><td>${fmt(s.sum)}</td></tr>`;
    }).join('');

    html += `<div class="full-panel">
      <div class="tabs">
        <button class="tab-btn active" onclick="switchTab(this,'pane-schema')">esquema</button>
        <button class="tab-btn" onclick="switchTab(this,'pane-preview')">prévia</button>
        <button class="tab-btn" onclick="switchTab(this,'pane-stats')">estatísticas</button>
      </div>
      <div id="pane-schema" class="tab-pane active">
        <div class="data-scroll">
          <table class="dt">
            <thead><tr><th>coluna</th><th>tipo</th><th>preenchido</th><th>completude</th><th>amostra</th></tr></thead>
            <tbody>${schemaRows}</tbody>
          </table>
        </div>
      </div>
      <div id="pane-preview" class="tab-pane">
        <div class="data-scroll">
          <table class="dt">
            <thead><tr>${cols.map(c => `<th>${c}</th>`).join('')}</tr></thead>
            <tbody>${previewRows}</tbody>
          </table>
        </div>
      </div>
      <div id="pane-stats" class="tab-pane">
        ${numCols.length ? `<div class="data-scroll"><table class="dt">
          <thead><tr><th>coluna</th><th>mín</th><th>máx</th><th>média</th><th>mediana</th><th>desvio</th><th>soma</th></tr></thead>
          <tbody>${statsRows}</tbody>
        </table></div>` : '<div style="padding:20px;text-align:center;font-size:13px;color:var(--text3)">nenhuma coluna numérica encontrada</div>'}
      </div>
    </div>`;

    if (numCols.length > 0) {
        const col1 = numCols[0];
        const s1 = getStats(data, col1);
        const bins = 10;
        const bsize = (s1.max - s1.min) / bins || 1;
        const hist = Array(bins).fill(0);
        data.forEach(r => {
            const v = parseFloat(r[col1]);
            if (!isNaN(v)) { const bi = Math.min(Math.floor((v - s1.min) / bsize), bins - 1); hist[bi]++; }
        });

        let chart2 = '';
        if (strCols.length > 0) {
            chart2 = `<div class="panel">
          <div class="panel-head"><div class="panel-title">top valores — ${strCols[0]}</div><span class="panel-pill">donut</span></div>
          <div class="panel-body"><div class="chart-wrap" style="height:220px"><canvas id="chart-cat"></canvas></div></div>
        </div>`;
        } else if (numCols.length > 1) {
            chart2 = `<div class="panel">
          <div class="panel-head"><div class="panel-title">${numCols[0]} × ${numCols[1]}</div><span class="panel-pill">scatter</span></div>
          <div class="panel-body"><div class="chart-wrap" style="height:220px"><canvas id="chart-scatter"></canvas></div></div>
        </div>`;
        }

        html += `<div class="panels-2col">
        <div class="panel">
          <div class="panel-head"><div class="panel-title">distribuição — ${col1}</div><span class="panel-pill">histograma</span></div>
          <div class="panel-body"><div class="chart-wrap" style="height:220px"><canvas id="chart-hist"></canvas></div></div>
        </div>
        ${chart2}
      </div>`;

      
    }

        html += `
    <div style="margin-bottom:16px">
    <button class="btn-primary" onclick="explicarDados()">
         Explicar meus dados
    </button>
    </div>
    `;

    const insights = [];
    if (missing > 0) insights.push(`${missing.toLocaleString('pt-BR')} valores ausentes detectados (${Math.round(missing / totalCells * 100)}% do total). Considere imputação ou remoção de registros incompletos.`);
    if (numCols.length > 0) {
        const s = getStats(data, numCols[0]);
        if (s && Math.abs(s.mean) > 0 && s.std / Math.abs(s.mean) > 1) {
            insights.push(`Alta variabilidade em "${numCols[0]}" — coeficiente de variação ${Math.round(s.std / Math.abs(s.mean) * 100)}%. Possíveis outliers que merecem investigação.`);
        }
    }
    if (strCols.length > 0) {
        const top = topValues(data, strCols[0], 1);
        if (top.length) insights.push(`Valor mais frequente em "${strCols[0]}": "${top[0][0]}" com ${top[0][1]} ocorrências (${Math.round(top[0][1] / data.length * 100)}% dos registros).`);
    }
    insights.push(`Dataset com ${cols.length} dimensões e ${data.length.toLocaleString('pt-BR')} observações — ${completeness}% completo. ${numCols.length > 0 ? 'Análise estatística disponível para ' + numCols.length + ' coluna(s) numérica(s).' : ''}`);

    html += `<div class="ai-box">
      <div class="ai-box-header">
        <span class="ai-chip">IA</span>
        <span class="ai-title">insights automáticos — ${file.name}</span>
      </div>
      <div class="ai-body">análise identificou os seguintes pontos relevantes:</div>
      <div class="insight-list">
        ${insights.map(i => `<div class="insight"><div class="insight-dot"></div><span>${i}</span></div>`).join('')}
      </div>
    </div>`;

    html += `<div id="explicacao-box"></div>`;

    document.getElementById('dash-content').innerHTML = html;

    if (numCols.length > 0) {
        const col1 = numCols[0];
        const s1 = getStats(data, col1);
        const bins = 10;
        const bsize = (s1.max - s1.min) / bins || 1;
        const hist = Array(bins).fill(0);
        data.forEach(r => {
            const v = parseFloat(r[col1]);
            if (!isNaN(v)) { const bi = Math.min(Math.floor((v - s1.min) / bsize), bins - 1); hist[bi]++; }
        });
        const histLabels = hist.map((_, i) => (s1.min + i * bsize).toFixed(1));

        const hc = document.getElementById('chart-hist');
        if (hc) {
            chartInstances.push(new Chart(hc, {
                type: 'bar',
                data: { labels: histLabels, datasets: [{ data: hist, backgroundColor: 'rgba(124,107,255,0.6)', borderColor: '#7c6bff', borderWidth: 1, borderRadius: 4 }] },
                options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#5a5a7a' } }, x: { grid: { display: false }, ticks: { color: '#5a5a7a', maxRotation: 45, font: { size: 9 } } } } }
            }));
        }

        if (strCols.length > 0) {
            const top = topValues(data, strCols[0], 6);
            const cc = document.getElementById('chart-cat');
            if (cc) {
                const palette = ['#7c6bff', '#e8ff5a', '#ff6b9d', '#4ade80', '#fbbf24', '#60a5fa'];
                chartInstances.push(new Chart(cc, {
                    type: 'doughnut',
                    data: { labels: top.map(([v]) => v), datasets: [{ data: top.map(([, n]) => n), backgroundColor: palette, borderWidth: 0 }] },
                    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'right', labels: { color: '#9898b8', font: { size: 11 }, boxWidth: 12, padding: 12 } } } }
                }));
            }
        } else if (numCols.length > 1) {
            const sc = document.getElementById('chart-scatter');
            if (sc) {
                const pts = data.slice(0, 300).map(r => ({ x: parseFloat(r[numCols[0]]), y: parseFloat(r[numCols[1]]) })).filter(p => !isNaN(p.x) && !isNaN(p.y));
                chartInstances.push(new Chart(sc, {
                    type: 'scatter',
                    data: { datasets: [{ data: pts, backgroundColor: 'rgba(124,107,255,0.5)', pointRadius: 3 }] },
                    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#5a5a7a' } }, y: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#5a5a7a' } } } }
                }));
            }
        }
    }
}

function explicarDados() {
  if (!parsedData) return;

  const data = parsedData;
  const total = data.length;
  const types = inferTypes(data);
  const cols = Object.keys(types);
  const numCols = cols.filter((c) => types[c] === "number");
  const insights = [];


  let texto = `Analisando ${total} registros com ${cols.length} colunas.\n\n`;

  cols.forEach((col) => {
    const vals = data.map((r) => r[col]).filter((v) => v !== "" && v != null);
    const completeness = (vals.length / total) * 100;

    if (completeness === 100) {
      insights.push(`✔ "${col}" está completa (sem valores ausentes)`);
    } else if (completeness < 80) {
      insights.push(
        `⚠️ "${col}" tem muitos valores ausentes (${Math.round(completeness)}%)`,
      );
    }
  });

  numCols.forEach((col) => {
    const s = getStats(data, col);
    if (!s) return;

    const cv = s.std / Math.abs(s.mean);

    if (cv > 1) {
      insights.push(
        `📊 "${col}" tem alta variabilidade → dados muito dispersos`,
      );
    }

    if (s.mean > s.median) {
      insights.push(
        `📈 "${col}" possui tendência a valores altos (assimetria positiva)`,
      );
    } else if (s.mean < s.median) {
      insights.push(`📉 "${col}" possui tendência a valores baixos`);
    }

    const outliers = detectOutliers(data, col);
    if (outliers > 0) {
      insights.push(
        `🚨 "${col}" possui ${outliers} valores fora do padrão (outliers)`,
      );
    }
  });

  const corr = correlationMatrix(data, numCols);

  corr.forEach((row) => {
    Object.entries(row.values).forEach(([col2, val]) => {
      if (row.col !== col2 && Math.abs(val) > 0.7) {
        insights.push(
          `🔗 "${row.col}" e "${col2}" têm forte relação (${val.toFixed(2)})`,
        );
      }
    });
  });

  cols
    .filter((c) => types[c] === "string")
    .forEach((col) => {
      const counts = {};
      data.forEach((r) => {
        const v = r[col] || "vazio";
        counts[v] = (counts[v] || 0) + 1;
      });

      const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];

      if (top && top[1] / total > 0.5) {
        insights.push(
          `🧩 "${col}" é dominada por "${top[0]}" (${Math.round(
            (top[1] / total) * 100,
          )}%)`,
        );
      }
    });

  texto += `Insights encontrados:\n\n`;
  texto += insights.map((i) => `• ${i}`).join("\n");

  texto += `\n\n💡 Recomendação: investigue variáveis com maior variação e possíveis relações entre elas.`;

  document.getElementById("explicacao-box").innerHTML = `
    <div class="ai-box">
        <div class="ai-title">Análise avançada dos dados</div>
        <pre style="white-space: pre-wrap;">${texto}</pre>
    </div>
  `;
}

document.querySelectorAll(".step-card").forEach((card) => {
  card.addEventListener("mousemove", (e) => {
    const rect = card.getBoundingClientRect();
    card.style.setProperty("--x", `${e.clientX - rect.left}px`);
    card.style.setProperty("--y", `${e.clientY - rect.top}px`);
  });
});

document.querySelectorAll(".step-card").forEach((card) => {
  card.addEventListener("touchstart", () => {
    card.style.transform = "scale(0.96)";
  });

  card.addEventListener("touchend", () => {
    card.style.transform = "";
  });
});

function switchTab(btn, id) {
    const panel = btn.closest('.full-panel');
    panel.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    panel.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('active'));
    document.getElementById(id).classList.add('active');
}

function quickQuery(query) {
    if (!parsedData) { alert('Carregue um arquivo primeiro.'); return; }
    const cols = Object.keys(parsedData[0] || {});
    const preview = parsedData.slice(0, 5).map(r => JSON.stringify(r)).join('\n');
    const msg = `${query}\n\nDataset: ${parsedData.length} linhas, ${cols.length} colunas (${cols.join(', ')})\n\nPrimeiras linhas:\n${preview}`;
    alert('Análise rápida:\n\n' + msg.substring(0, 300) + '...\n\n(Integre com sua API de IA para análise completa)');
}


hamburger.addEventListener('click', () => {
    const isOpen = mobileMenu.classList.toggle('open');
    hamburger.setAttribute('aria-expanded', isOpen);
    const bars = hamburger.querySelectorAll('span');
    if (isOpen) {
        bars[0].style.transform = 'translateY(7px) rotate(45deg)';
        bars[1].style.opacity = '0';
        bars[2].style.transform = 'translateY(-7px) rotate(-45deg)';
    } else {
        bars[0].style.transform = '';
        bars[1].style.opacity = '';
        bars[2].style.transform = '';
    }
});

function closeMobileMenu() {
    mobileMenu.classList.remove('open');
    const bars = hamburger.querySelectorAll('span');
    bars[0].style.transform = '';
    bars[1].style.opacity = '';
    bars[2].style.transform = '';
}

window.addEventListener('resize', () => {
    if (window.innerWidth > 900) closeMobileMenu();
});