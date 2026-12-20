/* ELEMENTA shared data. Kept as a classic script so the site also works from file://. */
window.ELEMENTA = window.ELEMENTA || {};

window.ELEMENTA.symbols = [
  'H','He','Li','Be','B','C','N','O','F','Ne','Na','Mg','Al','Si','P','S','Cl','Ar','K','Ca',
  'Sc','Ti','V','Cr','Mn','Fe','Co','Ni','Cu','Zn','Ga','Ge','As','Se','Br','Kr','Rb','Sr','Y','Zr',
  'Nb','Mo','Tc','Ru','Rh','Pd','Ag','Cd','In','Sn','Sb','Te','I','Xe','Cs','Ba','La','Ce','Pr','Nd',
  'Pm','Sm','Eu','Gd','Tb','Dy','Ho','Er','Tm','Yb','Lu','Hf','Ta','W','Re','Os','Ir','Pt','Au','Hg',
  'Tl','Pb','Bi','Po','At','Rn','Fr','Ra','Ac','Th','Pa','U','Np','Pu','Am','Cm','Bk','Cf','Es','Fm',
  'Md','No','Lr','Rf','Db','Sg','Bh','Hs','Mt','Ds','Rg','Cn','Nh','Fl','Mc','Lv','Ts','Og'
];

/* Homepage ticker: a compact edit of real IUPAC names, symbols and standard atomic weights. */
window.ELEMENTA.ticker = [
  { z: 1,  symbol: 'H',  name: '氢', mass: '1.008' },
  { z: 2,  symbol: 'He', name: '氦', mass: '4.0026' },
  { z: 3,  symbol: 'Li', name: '锂', mass: '6.94' },
  { z: 4,  symbol: 'Be', name: '铍', mass: '9.0122' },
  { z: 5,  symbol: 'B',  name: '硼', mass: '10.81' },
  { z: 6,  symbol: 'C',  name: '碳', mass: '12.011' },
  { z: 7,  symbol: 'N',  name: '氮', mass: '14.007' },
  { z: 8,  symbol: 'O',  name: '氧', mass: '15.999' },
  { z: 9,  symbol: 'F',  name: '氟', mass: '18.998' },
  { z: 10, symbol: 'Ne', name: '氖', mass: '20.180' },
  { z: 11, symbol: 'Na', name: '钠', mass: '22.990' },
  { z: 12, symbol: 'Mg', name: '镁', mass: '24.305' },
  { z: 13, symbol: 'Al', name: '铝', mass: '26.982' },
  { z: 14, symbol: 'Si', name: '硅', mass: '28.085' },
  { z: 15, symbol: 'P',  name: '磷', mass: '30.974' },
  { z: 16, symbol: 'S',  name: '硫', mass: '32.06' },
  { z: 17, symbol: 'Cl', name: '氯', mass: '35.45' },
  { z: 18, symbol: 'Ar', name: '氩', mass: '39.948' },
  { z: 19, symbol: 'K',  name: '钾', mass: '39.098' },
  { z: 20, symbol: 'Ca', name: '钙', mass: '40.078' },
  { z: 26, symbol: 'Fe', name: '铁', mass: '55.845' },
  { z: 29, symbol: 'Cu', name: '铜', mass: '63.546' },
  { z: 47, symbol: 'Ag', name: '银', mass: '107.87' },
  { z: 79, symbol: 'Au', name: '金', mass: '196.97' },
  { z: 80, symbol: 'Hg', name: '汞', mass: '200.59' },
  { z: 92, symbol: 'U',  name: '铀', mass: '238.03' }
];
