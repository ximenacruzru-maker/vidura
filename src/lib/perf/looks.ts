// The Arcade, Talavera, Astra and (seasonal) Halloween and Christmas themes and the extra typefaces for the original screens' colour system (lg:THEMES / lg:FONTS),
// which the Executive Dashboard shares. public/perf/engine.js carries the same definitions for the
// legacy screens; the database copies only hold the four original themes and three typefaces.
export const EXTRA_THEMES: Record<string, { name: string; swatch: string[]; vars: Record<string, string>; dark?: boolean; season?: { from: string; to: string } }> = {
  "arcade": {
    "name": "Arcade",
    "dark": true,
    "swatch": ["#070A1F", "#141A46", "#7C5CFF", "#00E5FF", "#FFD23F"],
    "vars": {
      "--ink": "#E8ECFF", "--mid": "#7C5CFF", "--card": "#0F1438", "--dark": "#050716", "--gold": "#FFD23F", "--gray": "#C9CFF5",
      "--line": "#2A2F6B", "--navy": "#050716", "--pale": "#141A46", "--line2": "#1E2357", "--muted": "#9AA3E0", "--night": "#050716",
      "--olive": "#39FF88", "--paper": "#070A1F", "--sideA": "#141A46", "--sideB": "#0D1236", "--sideC": "#070A1F", "--beaver": "#9AA3E0",
      "--bistre": "#00E5FF", "--forest": "#1C2160", "--garnet": "#FF5C7A", "--forest2": "#050716", "--forest3": "#2A2F6B", "--blue": "#7C5CFF", "--blue2": "#00E5FF"
    }
  },
  "astra": {
    "name": "Astra",
    "dark": true,
    "swatch": [
      "#0E0709",
      "#1A0D10",
      "#E5252E",
      "#FF7A45",
      "#F2E6E3"
    ],
    "vars": {
      "--ink": "#F2E6E3",
      "--mid": "#E5252E",
      "--card": "#1A0D10",
      "--dark": "#070304",
      "--gold": "#FFB36B",
      "--gray": "#D9C6C4",
      "--line": "#4A1D22",
      "--navy": "#070304",
      "--pale": "#22100F",
      "--line2": "#33141A",
      "--muted": "#BFA5A5",
      "--night": "#070304",
      "--olive": "#E5252E",
      "--paper": "#0E0709",
      "--sideA": "#160A0C",
      "--sideB": "#120709",
      "--sideC": "#0B0405",
      "--beaver": "#BFA5A5",
      "--bistre": "#FF4A4A",
      "--forest": "#2A1014",
      "--garnet": "#FF5A3C",
      "--forest2": "#070304",
      "--forest3": "#5A1E28",
      "--blue": "#E5252E",
      "--blue2": "#FF4A4A"
    }
  },
  "halloween": {
    "name": "Halloween",
    "dark": true,
    "season": {
      "from": "09-25",
      "to": "11-01"
    },
    "swatch": [
      "#1C0B33",
      "#2A1245",
      "#F07A12",
      "#6BD13A",
      "#F3E6CF"
    ],
    "vars": {
      "--ink": "#F3E6CF",
      "--mid": "#F07A12",
      "--card": "#1F0F33",
      "--dark": "#0B0710",
      "--gold": "#FFB44D",
      "--gray": "#D8C6E8",
      "--line": "#3B2257",
      "--navy": "#0B0710",
      "--pale": "#24103D",
      "--line2": "#2F1A48",
      "--muted": "#B9A3CF",
      "--night": "#0B0710",
      "--olive": "#F07A12",
      "--paper": "#141016",
      "--sideA": "#2A0F4A",
      "--sideB": "#200B3C",
      "--sideC": "#14072A",
      "--beaver": "#B9A3CF",
      "--bistre": "#9B5DE5",
      "--forest": "#2A1245",
      "--garnet": "#FF5A3C",
      "--forest2": "#0B0710",
      "--forest3": "#3A1A5E",
      "--blue": "#F07A12",
      "--blue2": "#FF9A2E"
    }
  },
  "christmas": {
    "name": "Christmas",
    "dark": true,
    "season": {
      "from": "11-02",
      "to": "01-06"
    },
    "swatch": [
      "#0E2619",
      "#143322",
      "#D4312F",
      "#E8C15A",
      "#F7F1E3"
    ],
    "vars": {
      "--ink": "#F7F1E3",
      "--mid": "#D4312F",
      "--card": "#143322",
      "--dark": "#0A1D13",
      "--gold": "#E8C15A",
      "--gray": "#C9DACE",
      "--line": "#2C5A41",
      "--navy": "#0A1D13",
      "--pale": "#173A28",
      "--line2": "#21452F",
      "--muted": "#B9CDBF",
      "--night": "#0A1D13",
      "--olive": "#D4312F",
      "--paper": "#0E2619",
      "--sideA": "#11301F",
      "--sideB": "#0C2116",
      "--sideC": "#0A1D13",
      "--beaver": "#B9CDBF",
      "--bistre": "#E8C15A",
      "--forest": "#143322",
      "--garnet": "#FF6B5A",
      "--forest2": "#0A1D13",
      "--forest3": "#1F4A33",
      "--blue": "#D4312F",
      "--blue2": "#E24B48"
    }
  },
  "talavera": {
    "name": "Talavera",
    "swatch": [
      "#C8692F",
      "#23359A",
      "#B4461E",
      "#E7B98E",
      "#F6EBD6"
    ],
    "vars": {
      "--ink": "#1E2240",
      "--mid": "#B4461E",
      "--card": "#FBF4E6",
      "--dark": "#1B2A6B",
      "--gold": "#D9A441",
      "--gray": "#5E4C3A",
      "--line": "#E6D3B6",
      "--navy": "#1B2A6B",
      "--pale": "#F3E6CF",
      "--line2": "#EFE2CB",
      "--muted": "#7A6652",
      "--night": "#1B2A6B",
      "--olive": "#23359A",
      "--paper": "#F6EBD6",
      "--sideA": "#C8692F",
      "--sideB": "#BB5C27",
      "--sideC": "#A94F21",
      "--beaver": "#8A5A3A",
      "--bistre": "#23359A",
      "--forest": "#23359A",
      "--garnet": "#B4461E",
      "--forest2": "#1B2A7A",
      "--forest3": "#23359A",
      "--blue": "#23359A",
      "--blue2": "#3A4FB8"
    }
  }
}

export const EXTRA_FONTS: Record<string, { name: string; note: string; serif: string; sans: string }> = {
  "groovy": {
    "name": "Groovy",
    "note": "Chunky seventies headlines over a soft, rounded body",
    "serif": "'Shrikhand',Georgia,serif",
    "sans": "'Nunito',Helvetica,Arial,sans-serif"
  },
  "modern": {
    "name": "Modern",
    "note": "Geometric grotesque headlines over a neutral body",
    "serif": "'Space Grotesk',ui-sans-serif,system-ui,sans-serif",
    "sans": "'Inter',ui-sans-serif,system-ui,sans-serif"
  },
  "classical": {
    "name": "Classical",
    "note": "Old-style Garamond headlines over a bookish serif body",
    "serif": "'Cormorant Garamond',Garamond,Georgia,serif",
    "sans": "'Lora',Georgia,serif"
  }
}
