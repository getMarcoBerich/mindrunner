export type EstimateQuestion = {
  id: string
  prompt: string
  answer: number
}

/** Original number prompts. The closer guess wins a shared space. */
export const estimates: EstimateQuestion[] = [
  { id: 'estimate-piano', prompt: 'How many keys are on a standard piano?', answer: 88 },
  { id: 'estimate-bones', prompt: 'How many bones are in a typical adult human body?', answer: 206 },
  { id: 'estimate-eiffel', prompt: 'How tall is the Eiffel Tower in meters?', answer: 330 },
  { id: 'estimate-day', prompt: 'How many minutes are in one day?', answer: 1440 },
  { id: 'estimate-boil', prompt: 'What is the boiling point of water in degrees Fahrenheit?', answer: 212 },
  { id: 'estimate-elements', prompt: 'How many elements are on the periodic table?', answer: 118 },
  { id: 'estimate-marathon', prompt: 'How many meters long is a marathon?', answer: 42195 },
  { id: 'estimate-everest', prompt: 'How high is Mount Everest in meters?', answer: 8849 },
  { id: 'estimate-un', prompt: 'How many countries are members of the United Nations?', answer: 193 },
  { id: 'estimate-sound', prompt: 'What is the speed of sound in meters per second at room temperature?', answer: 343 },
  { id: 'estimate-mile', prompt: 'How many centimeters are in one mile?', answer: 160934 },
  { id: 'estimate-wright', prompt: 'In which year did the Wright brothers fly the first powered airplane?', answer: 1903 },
  { id: 'estimate-harp', prompt: 'How many strings does a concert pedal harp have?', answer: 47 },
  { id: 'estimate-equator', prompt: 'How many kilometers is the equator around the Earth?', answer: 40075 },
  {
    id: 'estimate-chess',
    prompt: 'A chessboard is eight by eight. How many squares are there if larger squares made of smaller ones count too?',
    answer: 204,
  },
]
