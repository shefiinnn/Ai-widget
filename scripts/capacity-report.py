"""Regenerate the capacity note and PDF from saved JSON runs (requires reportlab)."""
import json
from pathlib import Path
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak

root=Path(__file__).resolve().parents[1]
results=root/'tests/load/results'
sustained='peak' if (results/'peak.json').exists() else 'peak-30m'
runs=[(name,json.loads((results/(file+'.json')).read_text())) for name,file in
      [('Sustained peak',sustained),('Baseline','baseline-15m'),('Single replica','verify'),('Slow provider','slow')] if (results/(file+'.json')).exists()]
if not runs: raise SystemExit('Record a load run first')
peak=runs[0][1]
navy='#192F43'
styles=getSampleStyleSheet()
for name,size,leading,color in [('title2',30,34,navy),('heading2',17,22,navy),('copy2',10.3,15,'#364C5A'),('fine2',8.5,12,'#506673'),('eyebrow',9,13,'#496A76')]:
    styles.add(ParagraphStyle(name,fontName='Helvetica-Bold' if name in ['title2','heading2','eyebrow'] else 'Helvetica',fontSize=size,leading=leading,textColor=colors.HexColor(color),spaceAfter=7))
def p(text,style='copy2'):return Paragraph(text,styles[style])
def draw_footer(canvas,doc):
    canvas.setStrokeColor(colors.HexColor('#C6D4DA'));canvas.line(20*mm,16*mm,190*mm,16*mm)
    canvas.setFont('Helvetica',8);canvas.setFillColor(colors.HexColor('#526773'));canvas.drawString(20*mm,11*mm,'FREQUENCY  /  ENGINEERING NOTE');canvas.drawRightString(190*mm,11*mm,str(doc.page))
    canvas.setTitle('Frequency | One million daily messages')
out=root/'output/pdf';out.mkdir(parents=True,exist_ok=True)
doc=SimpleDocTemplate(str(out/'Frequency-capacity.pdf'),pagesize=A4,leftMargin=20*mm,rightMargin=20*mm,topMargin=19*mm,bottomMargin=23*mm)
story=[p('FREQUENCY   /   CAPACITY ANALYSIS   /   01 DEC 2026','eyebrow'),p('Designing for one million daily messages','title2'),p('One unique inbound shopper turn counts as one message. A retry reuses its client message ID. Tool calls and streamed text fragments are measured separately.'),Spacer(1,4*mm)]
metrics=Table([['Daily volume','Per second','Per hour','Per 30 days'],['1,000,000','11.57','41,667','30 million']],colWidths=[45*mm,38*mm,38*mm,47*mm])
metrics.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,-1),colors.HexColor(navy)),('TEXTCOLOR',(0,0),(-1,-1),colors.white),('FONT',(0,0),(-1,0),'Helvetica',9),('FONT',(0,1),(-1,1),'Helvetica-Bold',19),('LEFTPADDING',(0,0),(-1,-1),10),('TOPPADDING',(0,0),(-1,0),10),('BOTTOMPADDING',(0,1),(-1,1),10)]))
story += [metrics,Spacer(1,8*mm),p('What the load tests measured','heading2'),p('Each run uses the real NestJS message endpoint, authenticated visitor sessions, catalogue or cart tools, streamed responses, and PostgreSQL persistence. A local simulator supplies the model delay. The API and load generator share the development machine.')]
rows=[['Run','Rate/s','Minutes','Completed','Errors','Dropped']]
for name,r in runs: rows.append([name,str(r['rate']),f"{r['seconds']/60:g}",f"{r['completed']:,}",str(r['errors']),str(r['dropped'])])
table=Table(rows,colWidths=[42*mm,20*mm,23*mm,34*mm,21*mm,28*mm])
table.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,0),colors.HexColor('#DCE9EA')),('FONT',(0,0),(-1,0),'Helvetica-Bold',9),('FONT',(0,1),(-1,-1),'Helvetica',9),('ROWBACKGROUNDS',(0,1),(-1,-1),[colors.white,colors.HexColor('#F1F5F4')]),('TOPPADDING',(0,0),(-1,-1),8),('BOTTOMPADDING',(0,0),(-1,-1),8)]))
story += [table,Spacer(1,6*mm),p('How to interpret the result','heading2'),p(f"The sustained run scheduled {peak['offered']:,} turns over {peak['seconds']//60} minutes. It completed {peak['completed']:,}. Its p95 completed-turn latency was {peak['p95TurnMs']:,} ms, including model delay. Concurrent cart reads had a p95 of {peak['p95CartReadMs']:,} ms."),p('A sustained peak run gives evidence for application throughput under that workload. A 24-hour endurance run, deployment-specific network tests and live model availability are separate validation steps. Free model quotas cover the interactive demo.'),PageBreak()]
story += [p('FREQUENCY   /   ENGINEERING EVIDENCE','eyebrow'),p('Peak sizing and reproducibility','title2'),p('1. Traffic shape','heading2'),p('One million divided by 86,400 seconds gives 11.57 messages per second. If 20% of arrivals fall in one hour, that hour averages 55.56 per second. A rounded 10x burst gives 116 per second. At this rate, a five-second mean response occupies about 580 streams. A fifteen-second mean raises this to 1,740.'),p('2. Reproduce the workload','heading2'),p('Build the API with pnpm build:api. Use a separate PostgreSQL database ending in _bench. Run pnpm bench peak for thirty minutes, pnpm bench baseline for fifteen minutes, or pnpm bench slow for the fifteen-second dependency scenario. The generator schedules arrivals on a wall clock, uses 64 visitor sessions and records late or failed arrivals.'),p('3. Read the bottleneck measurements','heading2')]
for name,r in runs:
    story.append(p(f"<b>{name}</b> &nbsp; p95 first event {r['p95FirstEventMs']:,} ms, turn {r['p95TurnMs']:,} ms, cart read {r['p95CartReadMs']:,} ms. Peak in flight {r['peakActive']:,}.",'fine2'))
story += [p('4. Bound the production claim','heading2'),p('The API releases database connections while waiting on the model. Shared counters reserve free-provider quota, and shop tools remain available in catalogue mode. Size the database pool across replicas and benchmark the deployed reverse proxy. Choose a retention period before provisioning storage for 30 million monthly turns.'),p(f"Measured host: {peak['host']['cpu']}, {peak['host']['logicalCPUs']} logical CPUs, {peak['host']['memoryGiB']} GiB RAM. Raw JSON, revision notes, concurrent workloads and limitations are recorded in docs/scale-1m.md.",'fine2')]
if peak.get('server'):
    measured=peak['server']
    story.extend([p('Runtime and free-tier budget','heading2'),
        p(f"The sustained run used {peak.get('replicas',1)} API processes. Combined sampled API RSS peaked at {measured['peakRssMiB']} MiB. The highest sampled total connection count was {measured['peakPoolConnections']}. A separate database audit checks accepted rows against persisted terminal replies."),
        p('The zero-purchase OpenRouter tier documents 50 requests per day. A shopping turn that calls the model twice uses two requests. Serving a million such turns would need two million model requests. Catalogue fallback remains available after the free budget runs out.'),
        p('<link href="https://openrouter.ai/docs/api/reference/limits" color="#285D79">OpenRouter usage limits</link>  /  Reproduction commands and full results are in the repository.','fine2')])
doc.build(story,onFirstPage=draw_footer,onLaterPages=draw_footer)

