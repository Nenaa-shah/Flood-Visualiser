/* The Venice flood of 12 November 2019. Every number here comes from a published source.

   peakCm       189 cm: ISPRA, and Cavaleri et al. 2020. An early report (CEDIM, 19 November 2019) used 187 cm.
   realShare    85 %: Cavaleri et al. 2020. 87 %: CEDIM.
   table        tide in cm, and percent of the historic centre flooded: City of Venice figures, printed in CEDIM table 2.
                They are worked out from surveyed ground heights, not counted during the flood.
   zeroOffsetCm Venice's tide zero (1897) is 23 cm below the national zero for land heights: City of Venice, 2009. */
export const VENICE_2019 = {
  lat: 45.437, lon: 12.336, km: 5, peakCm: 189, realShare: '85 to 87', zeroOffsetCm: 23,
  table: [[90, 2], [100, 5], [110, 12], [120, 28], [130, 46], [140, 59], [150, 70], [160, 77], [170, 82], [180, 85], [190, 88], [200, 91]],
  sources: [
    ['ISPRA: the 189 cm peak', 'https://isprambiente.gov.it/en/archive/news-and-other-events/ispra-news/2020/06/venice-2019-the-201dacqua-alta201d-year-a-focus-on-november-events'],
    ['Cavaleri and others, Oceanography, 2020: 85% flooded', 'https://tos.org/oceanography/article/the-2019-flooding-of-venice-and-its-implications-for-future-predictions'],
    ['CEDIM report, 2019: 87% flooded, and the table', 'https://www.cedim.kit.edu/download/FDA_VENICE_2019_draft_e.pdf'],
    ['City of Venice, 2009: the 23 cm difference between zeros', 'https://www.comune.venezia.it/sites/default/files/publicCPSM2/pubblicazioni/Venezia_altimetria_2009.pdf'],
  ],
};
