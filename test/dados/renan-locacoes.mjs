// Notas reais de locação de veículos de Renan Calheiros (CSV da CEAPS 2023–2026), resumidas.
const N = ['NORDEST LOCAÇÕES E EMPREENDIMENTOS  LTDA', '36.037.008/0001-70']
const R = ['ROTACAR LOCADORA', '24.472.748/0001-55']
const l = (ano, mes, forn, valor, det) => ({ ano, mes, forn, valor, det, cat: 0, data: '', cod: `${ano}${mes}` })
export const LOCACOES_RENAN = [
  l(2023, 1, R, 10000, 'Referente a locação de 1 veículo HILUX SW4 SRX 4X4 2.8 TDI de placa; QWH7H85, no período de 01/01/2023 a 31/01/2023 conforme contrato de locação de nº 00006/2022'),
  l(2023, 2, R, 10000, 'Referente a locação de 01 veículo Hillux SW4 SRX 4X4 2.8 TDI DE PLACA QWH7H85, no período de 01/02/2023 a 28/02/2023 (fevereiro/2023), conforme contrato de locação'),
  l(2023, 3, R, 10000, 'Referente a locação de 01 veículo HILUX SW4 SRX 4X4 2.8 TDI de Placa: QWH7H85, no período de 01/03/2023 a 31/03/23 (março/2023), conforme contrato de locação de'),
  l(2023, 4, R, 10000, 'Referente a locação de 01 veículo HILUX SW4 SRX 4X4 2.8 TDI de Placa: QWH7H85, no período de 01/04/2023 a 30/04/23 (abril/2023)'),
  l(2023, 5, R, 10000, 'Referente a locação de 01 veículo HILLUX SW4 SRX 4X4 2.8 TDI DE PLACA: QWH7H85, no período de 01/05/2023 a 31/05/2023 (maio/2023)'),
  l(2023, 6, R, 8000, 'Referente a locação de 01 veículo HILLUX SW4 SRX 4X4 2.8 TDI DE PLACA: QWH7H85, no período de 01/06/2023 a 24/06/2023 (JUNHO/2023)'),
  l(2023, 7, N, 10000, 'Locação de veículo modelo: MITSUBISHI/PAJERO SPORT HPE, ANO 2023, NO PERÍODO 01/07/2023 a 31/07/2023'),
  l(2023, 8, N, 10000, 'Locação de veículo modelo Mitsubishi/Pajero Sport HPE, ano 2023, cor branca, chassi MMBGUKS10PH004421, no período de 01/08/23 a 31/08/2023'),
  l(2023, 10, N, 10000, 'Locação de veículo modelo; MITSUBISHI/PAJERO SPORT HPE, ANO 2023, RENAVAM 01351289443, COR BRANCA, no período 01/10/23 a 31/10/23.'),
  l(2023, 11, N, 10000, 'Veículo modelo MITSUBISHI / PAJERO SPORT HPE, ano 2023, cor branca, chassi MMBGUKS10 PH00421 no período de 01/11/2023 a 30/11/2023'),
  l(2023, 12, N, 10000, 'Modelo MITSUBISHI/PAJERO SPORT HPE, ANO2023, PLACA SAF-5J66, RENAVAM01351289443, COR BRANCA, no período de 01/12/2023 a 31/12/2023'),
  l(2024, 5, N, 10000, 'Locação de veículo Modelo Mitsubish/Pajero Sport / HPE ano 2023, RENAVAM01351289443, Cor Branca, no período de 01/05/2024 a 31/05/2024'),
  l(2025, 9, N, 10000, 'Locação de veículo modelo Mitsubishi/Pajero Sport HPE, ano 2023, Renavam 01351289443, Cor Branca, Chassi MM9GUKS10, PH00421 no período de 01/09/2025 a 30/09/2025.'),
  l(2026, 6, N, 10000, 'Locação de veículo modelo I/Toyota Hilux SWSRXA4RD ,modelo 2025, RENAVAM 042251490 cor cinza, Chassi 8AJBA3FS4S0380137 no período de 01/06/2026 a 30/06/2026.'),
  l(2026, 7, N, 10000, ''),
  l(2026, 10, N, 9000, 'Locação de veículo modelo I/Toyota Hilux SWSRXA4RD, Cinza, Renavan 042251490 Modelo 2025 Chassi: 8AJBA3FS4S0380137 no Período 04/10/26 a 31/10/26'),
  l(2026, 12, N, 10000, 'Locação de veículo modelo I/Toyota Hilux SWSRXA4RD, Cinza, Renavan 042251490 Modelo 2025 Chassi: 8AJBA3FS4S0380137 no Período do mês de dezembro.'),
]
