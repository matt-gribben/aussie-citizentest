import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import type { BookletExcerpt, OptionId, Question } from '../types'
import { AnswerFeedback } from './AnswerFeedback'
import { BookletExcerptView } from './BookletExcerptView'
import { ListenButton } from './ListenButton'
import { Modal } from './Modal'
import type { ModalAction } from './Modal'
import { OptionList } from './OptionList'

const question: Question = {
  id: 'p1a-001',
  part: 1,
  isValues: false,
  topic: 'p1-first-peoples',
  section: 'Aboriginal and Torres Strait Islander peoples',
  prompt: 'Which statement is correct?',
  options: [
    { id: 'a', text: 'Option A text.', explanation: 'A is right because of the booklet.' },
    { id: 'b', text: 'Option B text.', explanation: 'B is wrong because it misstates the facts.' },
    { id: 'c', text: 'Option C text.', explanation: 'C is wrong because it is not stated.' },
  ],
  correctOptionId: 'a',
  sourceFile: 'part1-australia-and-its-people.md',
  sourceQuote: 'the fallback quote text',
  keyFact: 'Remember this fact plainly.',
  origin: 'generated',
  difficulty: 1,
}

const excerpt: BookletExcerpt = {
  sourceFile: 'part1-australia-and-its-people.md',
  fileTitle: 'Part 1: Australia and its people',
  section: 'Aboriginal and Torres Strait Islander peoples',
  headingPath: ['Part 1: Australia and its people', 'Aboriginal and Torres Strait Islander peoples'],
  paragraph: 'Alpha beta gamma delta.',
  quoteStart: 6,
  quoteEnd: 10,
}

describe('Modal', () => {
  const actions: readonly ModalAction[] = [
    { label: 'One', onClick: vi.fn() },
    { label: 'Two', onClick: vi.fn(), variant: 'secondary' },
  ]

  it('renders nothing when closed', () => {
    const { container } = render(
      <Modal open={false} title="Closed" actions={actions}>
        body
      </Modal>,
    )
    expect(container).toBeEmptyDOMElement()
  })

  it('is an alertdialog labelled by its title when open', () => {
    render(
      <Modal open title="Time is almost up" role="alertdialog" actions={actions}>
        body
      </Modal>,
    )
    const dialog = screen.getByRole('alertdialog', { name: 'Time is almost up' })
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(within(dialog).getByText('body')).toBeInTheDocument()
  })

  it('focuses the first action when none is marked autoFocus', () => {
    render(
      <Modal open title="T" actions={actions}>
        body
      </Modal>,
    )
    expect(screen.getByRole('button', { name: 'One' })).toHaveFocus()
  })

  it('focuses the autoFocus action', () => {
    render(
      <Modal
        open
        title="T"
        actions={[
          { label: 'One', onClick: vi.fn() },
          { label: 'Two', onClick: vi.fn(), autoFocus: true },
        ]}
      >
        body
      </Modal>,
    )
    expect(screen.getByRole('button', { name: 'Two' })).toHaveFocus()
  })

  it('calls onClose on Escape only when onClose is given', () => {
    const onClose = vi.fn()
    const { unmount } = render(
      <Modal open title="T" actions={actions} onClose={onClose}>
        body
      </Modal>,
    )
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
    unmount()

    render(
      <Modal open title="T" actions={actions}>
        body
      </Modal>,
    )
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('does nothing when the backdrop is clicked', () => {
    const onClose = vi.fn()
    const { container } = render(
      <Modal open title="T" actions={actions} onClose={onClose}>
        body
      </Modal>,
    )
    fireEvent.click(container.querySelector('.modal-backdrop') as HTMLElement)
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('calls the onClick of an action when it is clicked', () => {
    const onClick = vi.fn()
    render(
      <Modal open title="T" actions={[{ label: 'Go', onClick }]}>
        body
      </Modal>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Go' }))
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('traps Tab inside the dialog', () => {
    render(
      <Modal open title="T" actions={actions}>
        body
      </Modal>,
    )
    const one = screen.getByRole('button', { name: 'One' })
    const two = screen.getByRole('button', { name: 'Two' })

    two.focus()
    fireEvent.keyDown(two, { key: 'Tab' })
    expect(one).toHaveFocus()

    fireEvent.keyDown(one, { key: 'Tab', shiftKey: true })
    expect(two).toHaveFocus()
  })

  it('restores focus to the previous element when closed', () => {
    function Harness({ open }: { open: boolean }) {
      return (
        <>
          <button type="button">Trigger</button>
          <Modal open={open} title="T" actions={[{ label: 'OK', onClick: vi.fn() }]}>
            body
          </Modal>
        </>
      )
    }
    const { rerender } = render(<Harness open={false} />)
    const trigger = screen.getByRole('button', { name: 'Trigger' })
    trigger.focus()
    rerender(<Harness open />)
    expect(screen.getByRole('button', { name: 'OK' })).toHaveFocus()
    rerender(<Harness open={false} />)
    expect(trigger).toHaveFocus()
  })
})

describe('OptionList', () => {
  it('renders three radios in the given order', () => {
    render(
      <OptionList name="q-1" legend="Pick one" options={question.options} selectedId={null} onSelect={vi.fn()} />,
    )
    const radios = screen.getAllByRole('radio')
    expect(radios.map((radio) => (radio as HTMLInputElement).value)).toEqual(['a', 'b', 'c'])
    expect(screen.getByRole('group', { name: 'Pick one' })).toBeInTheDocument()
  })

  it('calls onSelect with the option id when clicked', () => {
    const onSelect = vi.fn()
    render(
      <OptionList name="q-1" legend="Pick one" options={question.options} selectedId={null} onSelect={onSelect} />,
    )
    fireEvent.click(screen.getByRole('radio', { name: 'Option B text.' }))
    expect(onSelect).toHaveBeenCalledWith('b')
  })

  it('disables every radio when disabled', () => {
    render(
      <OptionList name="q-1" legend="Pick one" options={question.options} selectedId="a" disabled />,
    )
    for (const radio of screen.getAllByRole('radio')) {
      expect(radio).toBeDisabled()
    }
  })

  it('reveals the correct answer and the wrong selection', () => {
    render(
      <OptionList
        name="q-1"
        legend="Pick one"
        options={question.options}
        selectedId="c"
        reveal={{ correctOptionId: 'a' }}
      />,
    )
    expect(screen.getByText('Correct answer').closest('label')).toHaveTextContent('Option A text.')
    expect(screen.getByText('Your answer').closest('label')).toHaveTextContent('Option C text.')
    expect(screen.getByText('Your answer').closest('label')).toHaveClass('option--incorrect')
  })
})

describe('AnswerFeedback', () => {
  it('shows both explanations and the key fact for a wrong choice', () => {
    render(<AnswerFeedback question={question} chosenOptionId="b" excerpt={excerpt} />)
    expect(screen.getByText('Incorrect')).toBeInTheDocument()
    expect(screen.getByText('Why this is the right answer')).toBeInTheDocument()
    expect(screen.getByText('A is right because of the booklet.')).toBeInTheDocument()
    expect(screen.getByText('Why your answer is wrong')).toBeInTheDocument()
    expect(screen.getByText('B is wrong because it misstates the facts.')).toBeInTheDocument()
    expect(screen.getByText('Remember this')).toBeInTheDocument()
    expect(screen.getByText('Remember this fact plainly.')).toBeInTheDocument()
  })

  it('hides "Why your answer is wrong" for a correct choice', () => {
    render(<AnswerFeedback question={question} chosenOptionId="a" excerpt={excerpt} />)
    expect(screen.getByText('Correct')).toBeInTheDocument()
    expect(screen.queryByText('Why your answer is wrong')).not.toBeInTheDocument()
  })

  it('says the question was not answered when the choice is null', () => {
    render(<AnswerFeedback question={question} chosenOptionId={null} excerpt={excerpt} />)
    expect(screen.getByText('Not answered')).toBeInTheDocument()
    expect(screen.getByText('You did not answer this question.')).toBeInTheDocument()
    expect(screen.queryByText('Why your answer is wrong')).not.toBeInTheDocument()
  })

  it('shows the fallback quote when the excerpt is null', () => {
    render(<AnswerFeedback question={question} chosenOptionId="a" excerpt={null} />)
    expect(screen.getByText('the fallback quote text')).toBeInTheDocument()
    expect(screen.getByText(`Our Common Bond > ${question.section}`)).toBeInTheDocument()
  })
})

describe('BookletExcerptView', () => {
  it('marks exactly the quoted text', () => {
    const { container } = render(
      <BookletExcerptView excerpt={excerpt} fallbackQuote="fallback" fallbackSection="Section" />,
    )
    expect(container.querySelector('mark')?.textContent).toBe('beta')
    expect(screen.getByText('Our Common Bond, Part 1: Australia and its people > Aboriginal and Torres Strait Islander peoples')).toBeInTheDocument()
  })

  it('shows the context and an ellipsis when the excerpt has context', () => {
    render(
      <BookletExcerptView
        excerpt={{ ...excerpt, context: 'The lead-in sentence.' }}
        fallbackQuote="fallback"
        fallbackSection="Section"
      />,
    )
    expect(screen.getByText('The lead-in sentence.')).toHaveClass('excerpt__context')
    expect(screen.getByText('…')).toBeInTheDocument()
  })
})

describe('ListenButton', () => {
  class FakeUtterance {
    text: string
    lang = ''
    rate = 1
    onend: (() => void) | null = null
    onerror: (() => void) | null = null
    constructor(text: string) {
      this.text = text
    }
  }

  function setSpeechSynthesis(value: unknown) {
    Object.defineProperty(window, 'speechSynthesis', { value, configurable: true, writable: true })
  }

  afterEach(() => {
    vi.unstubAllGlobals()
    delete (window as unknown as Record<string, unknown>).speechSynthesis
  })

  it('renders nothing without speechSynthesis', () => {
    delete (window as unknown as Record<string, unknown>).speechSynthesis
    const { container } = render(<ListenButton text="Hello" />)
    expect(container).toBeEmptyDOMElement()
  })

  it('speaks the text when clicked and toggles to Stop', () => {
    const speak = vi.fn()
    const cancel = vi.fn()
    setSpeechSynthesis({ speak, cancel })
    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance)

    render(<ListenButton text="Hello there" />)
    fireEvent.click(screen.getByRole('button', { name: 'Listen' }))

    expect(speak).toHaveBeenCalledTimes(1)
    const utterance = speak.mock.calls[0]?.[0] as FakeUtterance
    expect(utterance.text).toBe('Hello there')
    expect(utterance.lang).toBe('en-AU')
    expect(utterance.rate).toBe(1)

    const stop = screen.getByRole('button', { name: 'Stop' })
    expect(stop).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(stop)
    expect(cancel).toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Listen' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('cancels speech on unmount', () => {
    const cancel = vi.fn()
    setSpeechSynthesis({ speak: vi.fn(), cancel })
    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance)

    const { unmount } = render(<ListenButton text="Hello" />)
    cancel.mockClear()
    unmount()
    expect(cancel).toHaveBeenCalled()
  })
})

describe('components smoke: stateful OptionList in a parent', () => {
  it('updates the selection through onSelect', () => {
    function Parent() {
      const [selected, setSelected] = useState<OptionId | null>(null)
      return (
        <OptionList
          name="q-2"
          legend="Pick one"
          options={question.options}
          selectedId={selected}
          onSelect={setSelected}
        />
      )
    }
    render(<Parent />)
    act(() => {
      fireEvent.click(screen.getByRole('radio', { name: 'Option C text.' }))
    })
    expect(screen.getByRole('radio', { name: 'Option C text.' })).toBeChecked()
  })
})
