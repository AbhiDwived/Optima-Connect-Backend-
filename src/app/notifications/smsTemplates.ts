
const renderSmsTemplate = (_templateId: string, { otp }: Record<string, string>): string => {
  return `Your OTP for registration on Optima Connect web portal is ${otp}. Valid for 30 minutes. Please do not share this OTP.Regards,Optima connect`;
};

export { renderSmsTemplate };
