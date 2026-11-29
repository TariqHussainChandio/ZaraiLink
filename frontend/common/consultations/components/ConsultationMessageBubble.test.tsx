import React from 'react';
import { fireEvent, screen } from '@testing-library/react-native';
import { renderWithQuery } from '../../../testUtils/renderWithProviders';
import { formatTime } from '../../../utils/dates';
import { ConsultationMessageBubble } from './ConsultationMessageBubble';
import type { ConsultationMessageWithListing } from '../../../expert/types/expert';

const baseMessage: ConsultationMessageWithListing = {
  id: 'm1',
  consultation_id: 'c1',
  sender_id: 'u1',
  body: 'How do I treat leaf blight?',
  attachments: [],
  recommended_listing_id: null,
  recommended_listing: null,
  created_at: '2026-08-30T10:00:00.000Z',
};

describe('ConsultationMessageBubble', () => {
  it('renders the message body', async () => {
    await renderWithQuery(
      <ConsultationMessageBubble message={baseMessage} isOwn={false} senderName="Dr Ahsan" attachmentUrls={{}} />,
    );
    expect(screen.getByText('How do I treat leaf blight?')).toBeTruthy();
  });

  it('is one screen-reader stop naming the sender, the time and the text (A8)', async () => {
    const time = formatTime(baseMessage.created_at);
    const { rerender } = await renderWithQuery(
      <ConsultationMessageBubble message={baseMessage} isOwn={false} attachmentUrls={{}} senderName="Dr. Ahsan" />,
    );
    expect(screen.getByLabelText(`Dr. Ahsan, ${time}: How do I treat leaf blight?`)).toBeTruthy();

    // The viewer's own message is named "You" by the screen that renders it (FA-10); a photo-only message says so.
    await rerender(
      <ConsultationMessageBubble
        message={{ ...baseMessage, body: '', attachments: ['a.jpg'] }}
        isOwn={true}
        attachmentUrls={{}}
        senderName="You"
      />,
    );
    expect(screen.getByLabelText(`You, ${time}, 1 photo`)).toBeTruthy();
  });

  it('keeps a recommended listing as its own button outside the message stop', async () => {
    const message: ConsultationMessageWithListing = {
      ...baseMessage,
      recommended_listing_id: 'l1',
      recommended_listing: { id: 'l1', title: 'Copper Fungicide', price: 850, unit: 'bottle' },
    };
    await renderWithQuery(
      <ConsultationMessageBubble message={message} isOwn={false} senderName="Dr. Ahsan" attachmentUrls={{}} onPressRecommendation={() => {}} />,
    );
    expect(screen.getByRole('button', { name: 'Recommended listing: Copper Fungicide, Rs 850 per bottle' })).toBeTruthy();
  });

  it('renders a recommended listing and calls onPressRecommendation when tapped', async () => {
    const onPressRecommendation = jest.fn();
    const message: ConsultationMessageWithListing = {
      ...baseMessage,
      recommended_listing_id: 'l1',
      recommended_listing: {
        id: 'l1',
        title: 'Copper Fungicide',
        price: 850,
        unit: 'bottle',
      },
    };
    await renderWithQuery(
      <ConsultationMessageBubble
        message={message}
        isOwn={false}
        senderName="Dr Ahsan"
        attachmentUrls={{}}
        onPressRecommendation={onPressRecommendation}
      />,
    );
    expect(screen.getByText('Copper Fungicide')).toBeTruthy();
    expect(screen.getByText('Rs 850 / bottle')).toBeTruthy();
    fireEvent.press(screen.getByText('Copper Fungicide'));
    expect(onPressRecommendation).toHaveBeenCalledWith('l1');
  });

  it('renders an attachment image when a signed URL is available', async () => {
    const message: ConsultationMessageWithListing = {
      ...baseMessage,
      body: '',
      attachments: ['path/to/img.jpg'],
    };
    await renderWithQuery(
      <ConsultationMessageBubble
        message={message}
        isOwn={true}
        senderName="You"
        attachmentUrls={{ 'path/to/img.jpg': 'https://example.com/img.jpg' }}
      />,
    );
    expect(screen.getByTestId('attachment-image-path/to/img.jpg').props.source.uri).toBe('https://example.com/img.jpg');
  });

  it('says who wrote it, in words, as one stop with the time and the text', async () => {
    await renderWithQuery(
      <ConsultationMessageBubble message={baseMessage} isOwn={false} senderName="Dr Ahsan" attachmentUrls={{}} />,
    );
    expect(screen.getByLabelText(/^Dr Ahsan, .*: How do I treat leaf blight\?$/)).toBeTruthy();
    expect(screen.getByText('Dr Ahsan')).toBeTruthy();
  });

  it('labels each photo with its place and sender, and opens the one tapped', async () => {
    const onPressPhoto = jest.fn();
    const message: ConsultationMessageWithListing = {
      ...baseMessage,
      body: '',
      attachments: ['a.jpg', 'b.jpg'],
    };
    await renderWithQuery(
      <ConsultationMessageBubble
        message={message}
        isOwn={false}
        senderName="Ali Raza"
        attachmentUrls={{
          'a.jpg': 'https://example.com/a.jpg',
          'b.jpg': 'https://example.com/b.jpg',
        }}
        onPressPhoto={onPressPhoto}
      />,
    );
    await fireEvent.press(screen.getByLabelText('Photo 2 of 2 from Ali Raza'));
    expect(onPressPhoto).toHaveBeenCalledWith(1);
    expect(screen.getByLabelText(/^Ali Raza, .*, 2 photos$/)).toBeTruthy();
  });
});
