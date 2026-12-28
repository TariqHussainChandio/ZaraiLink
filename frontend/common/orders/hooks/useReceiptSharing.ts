// Sends a receipt out of the app: as text, or as a PDF made on the phone (U4). Nothing is uploaded.
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { Share } from 'react-native';
import { useSnackbar } from '../../components';
import { logger } from '../../../utils/logger';
import { useOrdersText } from '../i18n/translations';
import { receiptHtml, receiptText, type ReceiptDocument } from '../utils/receiptDocument';

export function useReceiptSharing(direction: 'ltr' | 'rtl') {
  const snackbar = useSnackbar();
  const t = useOrdersText();
  const [making, setMaking] = useState(false);

  const share = async (receipt: ReceiptDocument) => {
    try {
      await Share.share({ message: receiptText(receipt) });
    } catch (error) {
      logger.warn('receipt: could not share', error);
      snackbar.show(t('receipt.shareFailed'));
    }
  };

  // The share sheet is where Android offers "Save to Files", Drive and the printer.
  const sharePdf = async (receipt: ReceiptDocument) => {
    setMaking(true);
    try {
      const { uri } = await Print.printToFileAsync({ html: receiptHtml(receipt, direction) });
      await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: receipt.title });
    } catch (error) {
      logger.warn('receipt: could not make the PDF', error);
      snackbar.show(t('receipt.pdfFailed'));
    } finally {
      setMaking(false);
    }
  };

  return { share, sharePdf, making };
}
